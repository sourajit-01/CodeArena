package dev.codearena;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Practice {
    record ListName(@NotBlank @Size(max=80) String name) {}
    record Notes(@NotNull @Size(max=2000) String notes) {}

    private final JdbcTemplate db;
    private final boolean judging;
    private final boolean mentor;
    private final boolean live;

    Practice(JdbcTemplate db, @Value("${arena.judge-enabled}") boolean judging,
             @Value("${arena.ai-url}") String aiUrl, @Value("${arena.ai-key}") String aiKey,
             @Value("${arena.live-enabled:true}") boolean live) {
        this.db = db;
        this.judging = judging;
        this.mentor = !aiUrl.isBlank() && !aiKey.isBlank();
        this.live = live;
    }

    @GetMapping("/site-status")
    Map<String, Boolean> status() {
        return Map.of("accountsEnabled",true,"judgeEnabled",judging,"arenaAiEnabled",mentor,"liveUpdatesEnabled",live);
    }

    @GetMapping("/study-lists")
    List<Map<String, Object>> lists(Principal principal) {
        return db.queryForList("""
            select l.id,l.name,count(i.problem_id) as count
            from study_lists l left join study_list_items i on i.list_id=l.id
            where l.user_id=? group by l.id order by l.created_at,l.id
            """, SecurityConfig.user(principal));
    }

    @PostMapping("/study-lists") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String, Object> create(Principal principal, @Valid @RequestBody ListName body) {
        UUID user = SecurityConfig.user(principal);
        db.queryForObject("select id from users where id=? for update", UUID.class, user);
        if (db.queryForObject("select count(*) from study_lists where user_id=?", Integer.class, user) >= 30)
            throw ApiErrors.error(HttpStatus.TOO_MANY_REQUESTS, "You can keep up to 30 study lists.");
        UUID id = UUID.randomUUID();
        int added = db.update("insert into study_lists(id,user_id,name) values (?,?,?) on conflict do nothing",
            id,user,body.name().strip());
        if (added == 0) throw ApiErrors.error(HttpStatus.CONFLICT, "You already have a study list with that name.");
        return Map.of("id", id, "name", body.name().strip(), "count", 0);
    }

    @GetMapping("/study-lists/{id}/items")
    List<Map<String, Object>> items(Principal principal, @PathVariable UUID id) {
        UUID user = SecurityConfig.user(principal);
        requireList(id, user);
        return db.queryForList("""
            select p.slug,p.title,p.difficulty,i.notes
            from study_list_items i join study_lists l on l.id=i.list_id join problems p on p.id=i.problem_id
            where i.list_id=? and l.user_id=? and p.published order by i.added_at,i.problem_id
            """, id,user);
    }

    @PutMapping("/study-lists/{id}/items/{slug}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(Principal principal, @PathVariable UUID id, @PathVariable String slug, @Valid @RequestBody Notes body) {
        int saved = db.update("""
            insert into study_list_items(list_id,problem_id,notes)
            select l.id,p.id,? from study_lists l join problems p on p.slug=? and p.published
            where l.id=? and l.user_id=?
              and (exists(select 1 from bookmarks b where b.user_id=l.user_id and b.problem_id=p.id)
                or exists(select 1 from study_list_items i where i.list_id=l.id and i.problem_id=p.id))
            on conflict(list_id,problem_id) do update set notes=excluded.notes
            """, body.notes().strip(),slug,id,SecurityConfig.user(principal));
        if (saved == 0) throw ApiErrors.error(HttpStatus.NOT_FOUND, "Study list or bookmarked problem not found.");
    }

    @DeleteMapping("/study-lists/{id}/items/{slug}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(Principal principal, @PathVariable UUID id, @PathVariable String slug) {
        UUID user = SecurityConfig.user(principal);
        requireList(id,user);
        db.update("""
            delete from study_list_items i using study_lists l,problems p
            where i.list_id=l.id and i.problem_id=p.id and l.id=? and l.user_id=? and p.slug=?
            """,id,user,slug);
    }

    @DeleteMapping("/study-lists/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Principal principal, @PathVariable UUID id) {
        if (db.update("delete from study_lists where id=? and user_id=?",id,SecurityConfig.user(principal)) == 0)
            throw ApiErrors.error(HttpStatus.NOT_FOUND, "Study list not found.");
    }

    private void requireList(UUID id, UUID user) {
        if (!Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from study_lists where id=? and user_id=?)", Boolean.class,id,user)))
            throw ApiErrors.error(HttpStatus.NOT_FOUND, "Study list not found.");
    }
}
