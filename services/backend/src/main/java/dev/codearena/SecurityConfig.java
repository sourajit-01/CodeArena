package dev.codearena;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.*;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
class SecurityConfig {
    private final SecretKeySpec key;
    private final String origin;
    SecurityConfig(@Value("${arena.jwt-secret}") String secret, @Value("${arena.origin}") String origin) {
        if (secret.getBytes(StandardCharsets.UTF_8).length < 32) throw new IllegalArgumentException("ARENA_JWT_SECRET must contain at least 32 bytes");
        this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        this.origin = origin;
    }

    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean JwtEncoder jwtEncoder() { return new NimbusJwtEncoder(new ImmutableSecret<>(key)); }

    @Bean JwtDecoder jwtDecoder() {
        var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("codearena"));
        return decoder;
    }

    static String issue(JwtEncoder encoder, UUID user, UUID session) {
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer("codearena").subject(user.toString()).issuedAt(now)
            .expiresAt(now.plusSeconds(600)).claim("sid", session.toString()).build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }

    @Bean SecurityFilterChain security(HttpSecurity http, JdbcTemplate db) throws Exception {
        return http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .addFilterBefore(new MutationFilter(origin), BearerTokenAuthenticationFilter.class)
            .authorizeHttpRequests(r -> r
                .requestMatchers("/actuator/health", "/actuator/prometheus", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html", "/api/v1/auth/**", "/api/v1/live").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/site-status").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/problems/bookmarks").authenticated()
                .requestMatchers(HttpMethod.GET, "/api/v1/problems", "/api/v1/problems/daily", "/api/v1/problems/{slug}", "/api/v1/contests", "/api/v1/contests/{slug}", "/api/v1/contests/{slug}/standings", "/api/v1/leaderboards", "/api/v1/users/public/*", "/api/v1/discussions", "/api/v1/discussions/{id}").permitAll()
                .anyRequest().authenticated())
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((req, res, ex) -> reject(res, 401, "Sign in to continue."))
                .accessDeniedHandler((req, res, ex) -> reject(res, 403, "Access denied.")))
            .oauth2ResourceServer(r -> r
                .authenticationEntryPoint((req, res, ex) -> reject(res, 401, "Sign in again."))
                .bearerTokenResolver(req -> {
                    if (req.getRequestURI().startsWith("/api/v1/auth/") || req.getRequestURI().equals("/api/v1/live")) return null;
                    return cookie(req, "arena_access");
                })
                .jwt(jwt -> jwt.jwtAuthenticationConverter(token -> authenticate(db, token))))
            .build();
    }

    static AbstractAuthenticationToken authenticate(JdbcTemplate db, Jwt token) {
        var roles = db.queryForList("""
            select u.role from sessions s join users u on u.id=s.user_id
            where s.id=? and u.id=? and s.expires_at>now()
            """, String.class, UUID.fromString(token.getClaimAsString("sid")), UUID.fromString(token.getSubject()));
        if (roles.isEmpty()) throw new org.springframework.security.oauth2.server.resource.InvalidBearerTokenException("Session expired");
        return new JwtAuthenticationToken(token, List.of(new SimpleGrantedAuthority("ROLE_" + roles.getFirst())));
    }

    static UUID user(java.security.Principal principal) {
        return principal == null ? null : UUID.fromString(principal.getName());
    }

    static String cookie(HttpServletRequest req, String name) {
        if (req.getCookies() == null) return null;
        return Arrays.stream(req.getCookies()).filter(c -> name.equals(c.getName())).findFirst().map(Cookie::getValue).orElse(null);
    }

    static void reject(HttpServletResponse res, int status, String detail) throws IOException {
        res.setStatus(status);
        res.setContentType("application/problem+json");
        res.getWriter().write("{\"status\":" + status + ",\"detail\":\"" + detail + "\"}");
    }

    static final class MutationFilter extends OncePerRequestFilter {
        private final String origin;
        MutationFilter(String origin) { this.origin = origin; }
        @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws IOException, ServletException {
            boolean mutation = Set.of("POST", "PUT", "PATCH", "DELETE").contains(req.getMethod());
            if (req.getRequestURI().startsWith("/api/v1/") && mutation &&
                (!"web".equals(req.getHeader("X-CodeArena")) ||
                 (req.getHeader("Origin") != null && !origin.equals(req.getHeader("Origin"))))) {
                reject(res, 403, "Cross-origin request rejected.");
                return;
            }
            chain.doFilter(req, res);
        }
    }
}
