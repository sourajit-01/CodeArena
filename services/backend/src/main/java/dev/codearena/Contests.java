package dev.codearena;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Contests {
    record Rank(String username,long solved,Long penalty) {}
    record Create(@NotBlank @Size(max=100) String title,@NotBlank @Size(max=80) @Pattern(regexp="[a-z0-9]+(-[a-z0-9]+)*") String slug,
        @NotBlank @Size(max=3000) String description,@NotNull Instant startsAt,@NotNull Instant endsAt,Instant freezeAt,
        @NotEmpty @Size(max=12) List<@NotBlank String> problems,@Min(0) @Max(120) Integer penaltyMinutes) {}

    private final JdbcTemplate db;
    private final ProblemCatalog catalog;
    private final StringRedisTemplate redis;
    Contests(JdbcTemplate db,ProblemCatalog catalog,StringRedisTemplate redis){this.db=db;this.catalog=catalog;this.redis=redis;}

    @GetMapping("/contests")
    List<Map<String,Object>> list() {
        return db.queryForList(BASE+" order by c.starts_at desc limit 100");
    }

    @GetMapping("/contests/{slug}")
    Map<String,Object> one(@PathVariable String slug,Principal principal) {
        var row=find(slug);
        UUID contest=(UUID)row.get("id"),user=SecurityConfig.user(principal);
        boolean registered=Boolean.TRUE.equals(db.queryForObject(
            "select exists(select 1 from contest_registrations where contest_id=? and user_id=?)",Boolean.class,contest,user));
        var problems=db.queryForList("""
            select p.slug,p.title from contest_problems cp
            join contests c on c.id=cp.contest_id join problems p on p.id=cp.problem_id
            where c.id=? and c.starts_at<=now() and (c.ends_at<=now() or ?) order by cp.position
            """,contest,registered);
        row.put("registered",registered); row.put("problems",problems);
        return row;
    }

    @PostMapping("/contests/{slug}/register") @ResponseStatus(HttpStatus.NO_CONTENT)
    void register(@PathVariable String slug,Principal principal){
        UUID contest=(UUID)find(slug).get("id");
        int updated=db.update("""
            insert into contest_registrations(contest_id,user_id)
            select id,? from contests where id=? and ends_at>clock_timestamp() on conflict do nothing
            """,SecurityConfig.user(principal),contest);
        if(updated==0 && Boolean.FALSE.equals(db.queryForObject(
                "select exists(select 1 from contest_registrations where contest_id=? and user_id=?)",Boolean.class,contest,SecurityConfig.user(principal))))
            throw ApiErrors.error(HttpStatus.CONFLICT,"This contest has ended.");
    }

    @GetMapping("/contests/{slug}/standings")
    List<Rank> standings(@PathVariable String slug){
        var contest=(UUID)find(slug).get("id");
        return db.query(SCORING,(rs,i)->new Rank(rs.getString(1),rs.getLong(2),rs.getLong(3)),contest);
    }

    @GetMapping("/leaderboards")
    List<Rank> leaderboard(@RequestParam(defaultValue="all") String period){
        String window=switch(period){
            case "week"->"7 days";case "month"->"30 days";case "all"->null;
            default->throw ApiErrors.error(HttpStatus.BAD_REQUEST,"Unknown leaderboard period.");
        };
        String key="arena:rank:v1:"+period;
        try {
            var ranked=redis.opsForZSet().rangeWithScores(key,0,99);
            if(ranked!=null&&!ranked.isEmpty())return ranked.stream().map(r->new Rank(r.getValue(),-r.getScore().longValue(),null)).toList();
        } catch(DataAccessException ignored) { /* PostgreSQL remains authoritative. */ }
        var rows=db.query("""
            select u.username,count(distinct s.problem_id) solved from submissions s join users u on u.id=s.user_id
            where s.mode='SUBMIT' and s.verdict='ACCEPTED' and u.public_profile
              and (? or s.created_at>=now()-cast(? as interval))
            group by u.username order by solved desc,u.username collate "C" limit 100
            """,(rs,i)->new Rank(rs.getString(1),rs.getLong(2),null),window==null,window==null?"0 days":window);
        if(!rows.isEmpty())try {
            String temporary=key+":"+UUID.randomUUID();
            redis.opsForZSet().add(temporary,rows.stream().map(r->org.springframework.data.redis.core.ZSetOperations.TypedTuple.of(r.username(),-(double)r.solved())).collect(java.util.stream.Collectors.toSet()));
            redis.expire(temporary,java.time.Duration.ofSeconds(12));
            redis.rename(temporary,key);
        } catch(DataAccessException ignored) { /* This request already has authoritative rows. */ }
        return rows;
    }

    @PostMapping("/admin/contests") @PreAuthorize("hasRole('ADMINISTRATOR')") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String,Object> create(@Valid @RequestBody Create form,Principal principal){
        if(!form.startsAt().isBefore(form.endsAt()) || form.freezeAt()!=null&&(form.freezeAt().isBefore(form.startsAt())||form.freezeAt().isAfter(form.endsAt())))
            throw ApiErrors.error(HttpStatus.BAD_REQUEST,"Check contest start, end, and freeze times.");
        if(new HashSet<>(form.problems()).size()!=form.problems().size())throw ApiErrors.error(HttpStatus.BAD_REQUEST,"Problem slugs must be unique.");
        var id=UUID.randomUUID();
        db.update("""
            insert into contests(id,title,slug,description,starts_at,ends_at,freeze_at,penalty_minutes) values (?,?,?,?,?,?,?,?)
            """,id,form.title(),form.slug(),form.description(),Timestamp.from(form.startsAt()),Timestamp.from(form.endsAt()),
            form.freezeAt()==null?null:Timestamp.from(form.freezeAt()),form.penaltyMinutes()==null?20:form.penaltyMinutes());
        int position=0;
        for(String slug:form.problems())db.update("insert into contest_problems values (?,?,?)",id,catalog.id(slug),position++);
        db.update("insert into audit_log(user_id,action,target) values (?,'CREATE_CONTEST',?)",SecurityConfig.user(principal),id.toString());
        return one(form.slug(),principal);
    }

    private Map<String,Object> find(String slug){
        var rows=db.queryForList(BASE+" where c.slug=?",slug);
        if(rows.isEmpty())throw ApiErrors.error(HttpStatus.NOT_FOUND,"Contest not found.");
        return rows.getFirst();
    }
    private static final String BASE="""
        select c.id,c.slug,c.title,c.description,c.starts_at as "startsAt",c.ends_at as "endsAt",c.freeze_at as "freezeAt",
        c.rated,case when now()<c.starts_at then 'upcoming' when now()<c.ends_at then 'live' else 'ended' end phase,
        (select count(*) from contest_problems where contest_id=c.id) as "problemCount" from contests c
        """;
    static final String SCORING="""
        with eligible as (
          select s.*,c.starts_at,c.penalty_minutes from submissions s join contests c on c.id=s.contest_id
          where c.id=? and s.mode='SUBMIT' and s.created_at>=c.starts_at and s.created_at<c.ends_at
           and (c.freeze_at is null or c.ends_at<=now() or s.created_at<c.freeze_at)
        ), first_solve as (
          select distinct on(user_id,problem_id) * from eligible where verdict='ACCEPTED'
          order by user_id,problem_id,created_at,id
        ), per_solve as (
          select a.user_id,floor(extract(epoch from a.created_at-a.starts_at)/60)::bigint+
            a.penalty_minutes*(select count(*) from eligible f where f.user_id=a.user_id and f.problem_id=a.problem_id
                 and (f.created_at,f.id)<(a.created_at,a.id)
                 and f.verdict in ('WRONG_ANSWER','TIME_LIMIT_EXCEEDED','MEMORY_LIMIT_EXCEEDED','OUTPUT_LIMIT_EXCEEDED','RUNTIME_ERROR')) penalty
          from first_solve a
        )
        select u.username,count(*) solved,sum(p.penalty)::bigint total from per_solve p join users u on u.id=p.user_id
        group by u.username order by solved desc,total,u.username collate "C" limit 100
        """;
}
