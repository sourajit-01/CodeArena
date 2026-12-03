package dev.codearena;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Accounts {
    record Signup(@NotBlank @Pattern(regexp="[a-zA-Z0-9_]{3,24}") String username,
                  @NotBlank @Email @Size(max=254) String email, @NotBlank @Size(min=10,max=72) String password) {}
    record Login(@NotBlank @Email @Size(max=254) String email,@NotBlank @Size(max=72) String password) {}
    record EmailRequest(@NotBlank @Email @Size(max=254) String email) {}
    record Token(@NotBlank @Size(max=100) String token) {}
    record Reset(@NotBlank @Size(max=100) String token,@NotBlank @Size(min=10,max=72) String password) {}
    record Settings(@NotNull @Size(max=400) String bio, boolean publicProfile, Boolean publicPracticeStats) {}
    record Account(UUID id, String username, String email, String role, String bio, boolean publicProfile,
                   boolean verified, boolean publicPracticeStats) {}

    private final JdbcTemplate db;
    private final PasswordEncoder passwords;
    private final JwtEncoder tokens;
    private final JavaMailSender mail;
    private final Limits limits;
    private final boolean verification, secure;
    private final String origin, from, dummy;
    private static final SecureRandom RANDOM = new SecureRandom();

    Accounts(JdbcTemplate db, PasswordEncoder passwords, JwtEncoder tokens, JavaMailSender mail, Limits limits,
             @Value("${arena.verification-required}") boolean verification, @Value("${arena.secure-cookies}") boolean secure,
             @Value("${arena.origin}") String origin, @Value("${arena.mail-from}") String from) {
        this.db = db; this.passwords = passwords; this.tokens = tokens; this.mail = mail; this.limits = limits;
        this.verification = verification; this.secure = secure; this.origin = origin; this.from = from;
        this.dummy = passwords.encode(random());
    }

    @PostMapping("/auth/register") @Transactional
    ResponseEntity<?> signup(@Valid @RequestBody Signup form, HttpServletRequest request, HttpServletResponse response) {
        limits.consume("register:" + request.getRemoteAddr(), 12, 3600);
        var user = UUID.randomUUID();
        String email = normalized(form.email());
        db.update("insert into users(id,username,email,password_hash,verified) values (?,?,?,?,?)",
            user, normalized(form.username()), email, encode(form.password()), !verification);
        if (verification) {
            sendAccountToken(user, email, "VERIFY");
            return ResponseEntity.status(201).body(Map.of("verificationRequired", true));
        }
        createSession(user, response);
        return ResponseEntity.status(201).body(Map.of("verificationRequired", false));
    }

    @PostMapping("/auth/login") @Transactional
    Account login(@Valid @RequestBody Login form, HttpServletRequest req, HttpServletResponse response) {
        String email = normalized(form.email());
        limits.consume("login-ip:" + req.getRemoteAddr(), 35, 900);
        limits.consume("login-account:" + digest(email), 12, 900);
        var rows = db.queryForList("select id,password_hash,verified from users where email=?", email);
        var record = rows.isEmpty() ? Map.<String,Object>of() : rows.getFirst();
        boolean matches = validBytes(form.password()) && passwords.matches(form.password(), (String) record.getOrDefault("password_hash", dummy));
        if (!matches || record.isEmpty()) throw ApiErrors.error(HttpStatus.UNAUTHORIZED, "Email or password is incorrect.");
        if (verification && !Boolean.TRUE.equals(record.get("verified"))) throw ApiErrors.error(HttpStatus.FORBIDDEN, "Verify your email before signing in.");
        var userId = (UUID) record.get("id");
        createSession(userId, response);
        return account(userId);
    }

    @PostMapping("/auth/refresh") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void refresh(HttpServletRequest request, HttpServletResponse response) {
        var previous = SecurityConfig.cookie(request, "arena_refresh");
        if (previous == null || previous.length() > 100) throw ApiErrors.error(HttpStatus.UNAUTHORIZED, "Session expired.");
        var matches = db.queryForList("select id,user_id from sessions where token_hash=? and expires_at>now() for update", digest(previous));
        if (matches.isEmpty()) throw ApiErrors.error(HttpStatus.UNAUTHORIZED, "Session expired.");
        var row = matches.getFirst();
        var replacement = random();
        var session = (UUID) row.get("id");
        db.update("update sessions set token_hash=? where id=?", digest(replacement), session);
        var seconds = db.queryForObject("select greatest(1,extract(epoch from expires_at-now())::bigint) from sessions where id=?", Long.class, session);
        cookies(response, (UUID) row.get("user_id"), session, replacement, seconds == null ? 1 : seconds);
    }

    @PostMapping("/auth/logout") @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request, HttpServletResponse response) {
        var token = SecurityConfig.cookie(request, "arena_refresh");
        if (token != null && token.length() <= 100) db.update("delete from sessions where token_hash=?", digest(token));
        cookie(response, "arena_access", "", "/", 0);
        cookie(response, "arena_refresh", "", "/api/v1/auth", 0);
    }

    @PostMapping("/auth/verify") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void verify(@Valid @RequestBody Token form) {
        db.update("update users set verified=true where id=?", consume(form.token(), "VERIFY"));
    }

    @PostMapping("/auth/forgot") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void forgot(@Valid @RequestBody EmailRequest form, HttpServletRequest req) { sendIfEligible(form, req, "RESET"); }

    @PostMapping("/auth/resend") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void resend(@Valid @RequestBody EmailRequest form, HttpServletRequest req) { sendIfEligible(form, req, "VERIFY"); }

    @PostMapping("/auth/reset") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void reset(@Valid @RequestBody Reset form) {
        var id = consume(form.token(), "RESET");
        db.update("update users set password_hash=? where id=?", encode(form.password()), id);
        db.update("delete from sessions where user_id=?", id);
    }

    @GetMapping("/users/me")
    Account me(Principal principal) { return account(SecurityConfig.user(principal)); }

    @PatchMapping("/users/me") @Transactional
    Account update(Principal principal, @Valid @RequestBody Settings form) {
        var id = SecurityConfig.user(principal);
        db.update("""
            update users set bio=?,public_profile=?,
              public_practice_stats=coalesce(cast(? as boolean),public_practice_stats) and ?
            where id=?
            """, form.bio().strip(), form.publicProfile(), form.publicPracticeStats(), form.publicProfile(), id);
        return account(id);
    }

    @GetMapping("/users/public/{username}")
    Map<String, Object> profile(@PathVariable String username) {
        var rows = db.queryForList("""
            select u.id,u.username,u.bio,u.created_at,u.public_practice_stats as "practiceStatsShared",
              (select count(distinct problem_id) from submissions s where s.user_id=u.id and mode='SUBMIT' and verdict='ACCEPTED') solved
            from users u where u.username=? and u.public_profile
            """, normalized(username));
        if (rows.isEmpty()) throw ApiErrors.error(HttpStatus.NOT_FOUND, "Profile not found.");
        var profile = rows.getFirst();
        Object user = profile.remove("id");
        if (!Boolean.TRUE.equals(profile.get("practiceStatsShared"))) return profile;
        profile.put("topics", db.queryForList("""
            select t.name,count(distinct s.problem_id) as solved
            from submissions s join problem_tags pt on pt.problem_id=s.problem_id join tags t on t.id=pt.tag_id
            where s.user_id=? and s.mode='SUBMIT' and s.verdict='ACCEPTED'
            group by t.name order by solved desc,t.name limit 5
            """,user));
        profile.put("contests", db.queryForList("""
            select c.slug,c.title,count(distinct s.problem_id) filter(where s.verdict='ACCEPTED') as solved
            from contests c join submissions s on s.contest_id=c.id
            where s.user_id=? and c.ends_at<=now() and s.mode='SUBMIT'
              and s.created_at>=c.starts_at and s.created_at<c.ends_at
            group by c.id order by c.ends_at desc,c.id limit 10
            """,user));
        return profile;
    }

    @GetMapping("/users/me/sessions")
    List<Map<String,Object>> sessions(Principal principal) {
        return db.queryForList("select id,created_at,expires_at from sessions where user_id=? and expires_at>now() order by created_at desc",
            SecurityConfig.user(principal));
    }

    @DeleteMapping("/users/me/sessions/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(Principal principal, @PathVariable UUID id) {
        db.update("delete from sessions where id=? and user_id=?", id, SecurityConfig.user(principal));
    }

    @DeleteMapping("/users/me") @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Principal principal, @Valid @RequestBody Login form, HttpServletRequest req, HttpServletResponse res) {
        var id = SecurityConfig.user(principal);
        limits.consume("delete:" + id, 5, 900);
        var hashes = db.queryForList("select password_hash from users where id=? and email=?", String.class, id, normalized(form.email()));
        if (hashes.isEmpty() || !validBytes(form.password()) || !passwords.matches(form.password(), hashes.getFirst())) throw ApiErrors.error(HttpStatus.FORBIDDEN, "Incorrect password.");
        db.update("delete from users where id=?", id);
        logout(req, res);
    }

    private Account account(UUID id) {
        return db.queryForObject("select * from users where id=?", (rs, i) -> new Account(id, rs.getString("username"),
            rs.getString("email"), rs.getString("role"), rs.getString("bio"), rs.getBoolean("public_profile"),
            rs.getBoolean("verified"), rs.getBoolean("public_practice_stats")), id);
    }

    private void sendIfEligible(EmailRequest form, HttpServletRequest req, String purpose) {
        String email = normalized(form.email());
        limits.consume(purpose + ":ip:" + req.getRemoteAddr(), 18, 3600);
        limits.consume(purpose + ":email:" + digest(email), 4, 3600);
        var rows = db.queryForList("select id,verified from users where email=?", email);
        if (!rows.isEmpty() && ("RESET".equals(purpose) || !Boolean.TRUE.equals(rows.getFirst().get("verified")))) {
            sendAccountToken((UUID) rows.getFirst().get("id"), email, purpose);
        }
    }

    private void sendAccountToken(UUID user, String email, String purpose) {
        String token = random();
        db.queryForObject("select id from users where id=? for update", UUID.class, user);
        db.update("delete from account_tokens where user_id=? and purpose=?", user, purpose);
        db.update("insert into account_tokens values (?,?,?,now()+make_interval(secs=>?))", digest(token), user, purpose, "RESET".equals(purpose) ? 1800 : 86400);
        var message = new SimpleMailMessage();
        message.setFrom(from); message.setTo(email);
        message.setSubject("RESET".equals(purpose) ? "Reset your CodeArena password" : "Verify your CodeArena account");
        message.setText(message.getSubject() + "\n\n" + origin + ("RESET".equals(purpose) ? "/reset-password" : "/verify") + "#token=" + token);
        mail.send(message);
    }

    private UUID consume(String token, String purpose) {
        var rows = db.queryForList("delete from account_tokens where token_hash=? and purpose=? and expires_at>now() returning user_id", UUID.class, digest(token), purpose);
        if (rows.isEmpty()) throw ApiErrors.error(HttpStatus.BAD_REQUEST, "The link is invalid or has expired.");
        return rows.getFirst();
    }

    private void createSession(UUID user, HttpServletResponse res) {
        var session = UUID.randomUUID();
        String refresh = random();
        db.update("insert into sessions(id,user_id,token_hash,expires_at) values (?,?,?,now()+interval '30 days')", session,user,digest(refresh));
        cookies(res, user, session, refresh, Duration.ofDays(30).toSeconds());
    }

    private void cookies(HttpServletResponse res, UUID user, UUID session, String refresh, long seconds) {
        cookie(res, "arena_access", SecurityConfig.issue(tokens,user,session), "/", 600);
        cookie(res, "arena_refresh", refresh, "/api/v1/auth", seconds);
    }

    private void cookie(HttpServletResponse res, String name, String value, String path, long seconds) {
        res.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(name,value).httpOnly(true).secure(secure)
            .sameSite("Lax").path(path).maxAge(seconds).build().toString());
    }

    private String encode(String value) {
        if (!validBytes(value)) throw ApiErrors.error(HttpStatus.BAD_REQUEST, "Password exceeds the 72-byte limit.");
        return passwords.encode(value);
    }

    private static boolean validBytes(String value) { return value.getBytes(StandardCharsets.UTF_8).length <= 72; }
    private static String normalized(String value) { return value.strip().toLowerCase(Locale.ROOT); }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String digest(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }
}
