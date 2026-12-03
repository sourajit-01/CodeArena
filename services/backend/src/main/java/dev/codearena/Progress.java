package dev.codearena;

import java.security.Principal;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Progress {
    record Count(String name,int count) {}
    record Day(String day,int count) {}
    private final JdbcTemplate db;
    Progress(JdbcTemplate db){this.db=db;}

    @GetMapping("/analytics") Map<String,Object> summary(Principal principal){
        UUID user=SecurityConfig.user(principal);
        var totals=db.queryForMap("""
            select count(*) submissions,count(*) filter(where verdict='ACCEPTED') accepted,
              count(distinct problem_id) filter(where verdict='ACCEPTED') solved from submissions where user_id=? and mode='SUBMIT'
            """,user);
        var counted=db.query("""
            select (created_at at time zone 'UTC')::date d,count(*) n from submissions
            where user_id=? and mode='SUBMIT' group by d order by d
            """,(rs,i)->Map.entry(rs.getObject("d",LocalDate.class),rs.getInt("n")),user);
        var dates=new TreeMap<LocalDate,Integer>();
        counted.forEach(day->dates.put(day.getKey(),day.getValue()));
        LocalDate today=LocalDate.now(ZoneOffset.UTC);
        int[] streak=streaks(dates.navigableKeySet(),today);
        totals.put("streak",streak[0]); totals.put("longestStreak",streak[1]);
        totals.put("activity",today.minusDays(181).datesUntil(today.plusDays(1)).map(d->new Day(d.toString(),dates.getOrDefault(d,0))).toList());
        totals.put("difficulty",db.query("""
            select p.difficulty,count(distinct p.id) n from submissions s join problems p on p.id=s.problem_id
            where s.mode='SUBMIT' and s.verdict='ACCEPTED' and s.user_id=? group by p.difficulty
            """,(rs,i)->new Count(rs.getString(1),rs.getInt(2)),user));
        totals.put("topics",db.query("""
            select t.name,count(distinct p.problem_id) n from submissions s join problem_tags p on p.problem_id=s.problem_id
            join tags t on p.tag_id=t.id where s.user_id=? and s.verdict='ACCEPTED' and s.mode='SUBMIT' group by t.name order by n desc,t.name
            """,(rs,i)->new Count(rs.getString(1),rs.getInt(2)),user));
        totals.put("recommendations",db.queryForList("""
            with solved as (select distinct problem_id from submissions where user_id=? and mode='SUBMIT' and verdict='ACCEPTED'),
            mastery as (select tag_id,count(*) n from problem_tags join solved using(problem_id) group by tag_id)
            select p.slug from problems p left join problem_tags pt on pt.problem_id=p.id left join mastery m on m.tag_id=pt.tag_id
            where p.published and not exists(select 1 from solved s where s.problem_id=p.id)
            group by p.id order by avg(coalesce(m.n,0)),case p.difficulty when 'Easy' then 0 when 'Medium' then 1 else 2 end,p.id limit 5
            """,String.class,user));
        totals.put("achievements",db.queryForList("""
            select a.title from user_achievements u join achievements a using(code) where u.user_id=? order by u.awarded_at
            """,String.class,user));
        return totals;
    }
    @GetMapping("/analytics/solved") List<String> solved(Principal principal){
        return db.queryForList("""
            select distinct p.slug from submissions s join problems p on p.id=s.problem_id
            where s.user_id=? and s.verdict='ACCEPTED' and s.mode='SUBMIT' order by p.slug
            """,String.class,SecurityConfig.user(principal));
    }
    @GetMapping("/notifications") List<Map<String,Object>> notifications(Principal principal){
        return db.queryForList("select id,body,created_at,read_at from notifications where user_id=? order by created_at desc limit 50",SecurityConfig.user(principal));
    }
    @PatchMapping("/notifications/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@PathVariable UUID id,Principal principal){
        db.update("update notifications set read_at=coalesce(read_at,now()) where id=? and user_id=?",id,SecurityConfig.user(principal));
    }

    static int[] streaks(NavigableSet<LocalDate> days,LocalDate today) {
        int longest=0, chain=0, current=0;
        LocalDate previous=null;
        for(var day:days.headSet(today,true)){
            chain=previous!=null&&previous.plusDays(1).equals(day)?chain+1:1;
            longest=Math.max(longest,chain);
            previous=day;
        }
        if(previous!=null&&!previous.isBefore(today.minusDays(1)))current=chain;
        return new int[]{current,longest};
    }
}
