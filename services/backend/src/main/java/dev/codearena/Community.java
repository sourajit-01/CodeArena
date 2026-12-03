package dev.codearena;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Community {
    record Post(@NotBlank @Size(max=120) String title,@NotBlank @Size(max=8000) String body,boolean spoiler,@Size(max=100) String problem) {}
    record Reply(@NotBlank @Size(max=3000) String body) {}
    record Report(@NotBlank @Size(max=400) String reason) {}
    private final JdbcTemplate db;
    private final ProblemCatalog catalog;
    private final Limits limits;
    Community(JdbcTemplate db,ProblemCatalog catalog,Limits limits){this.db=db;this.catalog=catalog;this.limits=limits;}

    @GetMapping("/discussions") List<Map<String,Object>> list(Principal principal,@RequestParam(defaultValue="") String problem,@RequestParam(defaultValue="0") int page){
        guard(principal);
        return db.queryForList(BASE+"""
            left join problems p on p.id=d.problem_id where (?='' or p.slug=?) order by d.created_at desc limit 20 offset ?
            """,problem,problem,Math.clamp(page,0,10_000)*20);
    }
    @GetMapping("/discussions/{id}") Map<String,Object> detail(Principal principal,@PathVariable UUID id){
        guard(principal);
        var rows=db.queryForList(BASE+" where d.id=?",id);
        if(rows.isEmpty())throw ApiErrors.error(HttpStatus.NOT_FOUND,"Discussion not found.");
        var row=rows.getFirst();
        row.put("replies",db.queryForList("""
            select c.id,u.username,c.body,c.created_at from comments c join users u on u.id=c.user_id
            where c.discussion_id=? order by c.created_at limit 100
            """,id));
        return row;
    }
    @PostMapping("/discussions") @ResponseStatus(HttpStatus.CREATED)
    Map<String,Object> create(Principal principal,@Valid @RequestBody Post form){
        guard(principal);
        var user=SecurityConfig.user(principal);
        limits.consume("post:"+user,8,3600);
        var id=UUID.randomUUID();
        db.update("insert into discussions(id,user_id,problem_id,title,body,spoiler) values (?,?,?,?,?,?)",
            id,user,form.problem()==null?null:catalog.id(form.problem()),form.title().strip(),form.body().strip(),form.spoiler());
        return detail(principal,id);
    }
    @PostMapping("/discussions/{id}/comments") @ResponseStatus(HttpStatus.NO_CONTENT)
    void reply(Principal principal,@PathVariable UUID id,@Valid @RequestBody Reply form){
        guard(principal);
        var user=SecurityConfig.user(principal);
        limits.consume("reply:"+user,20,3600);
        if(db.update("insert into comments(id,discussion_id,user_id,body) select ?,id,?,? from discussions where id=?",UUID.randomUUID(),user,form.body().strip(),id)==0)
            throw ApiErrors.error(HttpStatus.NOT_FOUND,"Discussion not found.");
    }
    @PostMapping("/discussions/{id}/vote") @ResponseStatus(HttpStatus.NO_CONTENT)
    void vote(Principal principal,@PathVariable UUID id){
        guard(principal);
        var user=SecurityConfig.user(principal);
        limits.consume("vote:"+user,60,60);
        db.update("insert into votes select id,? from discussions where id=? on conflict do nothing",user,id);
    }
    @PostMapping("/discussions/{id}/report") @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(Principal principal,@PathVariable UUID id,@Valid @RequestBody Report form){
        var user=SecurityConfig.user(principal);
        limits.consume("report:"+user,10,3600);
        db.update("insert into reports(id,discussion_id,user_id,reason) select ?,id,?,? from discussions where id=? on conflict do nothing",UUID.randomUUID(),user,form.reason().strip(),id);
    }
    @GetMapping("/admin/summary") @PreAuthorize("hasRole('ADMINISTRATOR')")
    Map<String,Object> admin(){
        return db.queryForMap("""
            select (select count(*) from execution_jobs where not done) queued,
                   (select count(*) from execution_jobs where not done and lease_until>now()) leased,
                   (select count(*) from problems where published) problems,(select count(*) from users) users,
                   (select count(*) from reports where resolved_at is null) reports
            """);
    }
    @GetMapping("/admin/reports") @PreAuthorize("hasAnyRole('ADMINISTRATOR','MODERATOR')")
    List<Map<String,Object>> reports(){
        return db.queryForList("""
            select r.id,r.discussion_id,d.title,r.reason,r.created_at from reports r join discussions d on d.id=r.discussion_id
            where r.resolved_at is null order by r.created_at limit 100
            """);
    }
    @PatchMapping("/admin/reports/{id}") @PreAuthorize("hasAnyRole('ADMINISTRATOR','MODERATOR')") @Transactional @ResponseStatus(HttpStatus.NO_CONTENT)
    void resolve(Principal principal,@PathVariable UUID id){
        if(db.update("update reports set resolved_at=now() where id=? and resolved_at is null",id)==1)
            db.update("insert into audit_log(user_id,action,target) values (?,'RESOLVE_REPORT',?)",SecurityConfig.user(principal),id.toString());
    }
    void guard(Principal principal){
        if(principal!=null&&Boolean.TRUE.equals(db.queryForObject("""
            select exists(select 1 from contests c join contest_registrations r on r.contest_id=c.id
            where r.user_id=? and c.rated and c.starts_at<=clock_timestamp() and c.ends_at>clock_timestamp())
            """,Boolean.class,SecurityConfig.user(principal))))throw ApiErrors.error(HttpStatus.FORBIDDEN,"This feature is restricted during your rated contest.");
    }
    private static final String BASE="""
        select d.id,u.username,d.title,d.body,d.spoiler,d.created_at as "createdAt",
        (select count(*) from votes v where v.discussion_id=d.id) votes,
        (select count(*) from comments c where c.discussion_id=d.id) comments
        from discussions d join users u on d.user_id=u.id
        """;
}
