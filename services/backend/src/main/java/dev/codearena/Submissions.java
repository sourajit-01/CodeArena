package dev.codearena;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Submissions {
    record Request(@NotBlank @Size(max=100) String slug,
        @NotBlank @Pattern(regexp=JudgeLanguages.ALLOWED) String language,
        @NotBlank @Size(max=50000) String source,
        @NotBlank @Pattern(regexp="RUN|SUBMIT") String mode,
        @Size(max=100) String contest,@Size(max=32768) String customInput,@NotNull UUID requestId) {}

    private final JdbcTemplate db;
    private final ProblemCatalog catalog;
    private final Limits limits;
    private final boolean judge;
    private final TransactionTemplate transactions;
    private final ObjectProvider<JudgeWorker> worker;
    private final boolean inline;
    Submissions(JdbcTemplate db,ProblemCatalog catalog,Limits limits,TransactionTemplate transactions,
            ObjectProvider<JudgeWorker> worker,@Value("${arena.judge-enabled}") boolean judge,
            @Value("${arena.inline-judge:false}") boolean inline) {
        this.db=db;this.catalog=catalog;this.limits=limits;this.transactions=transactions;
        this.worker=worker;this.judge=judge;this.inline=inline;
    }

    @PostMapping({"/submissions","/executions"}) @ResponseStatus(HttpStatus.ACCEPTED)
    Map<String,Object> create(Principal principal,@Valid @RequestBody Request form) {
        if (!judge) throw ApiErrors.error(HttpStatus.SERVICE_UNAVAILABLE,"Code execution is disabled on this deployment.");
        UUID id=transactions.execute(status->enqueue(SecurityConfig.user(principal),form));
        return detail(principal,id);
    }

    private UUID enqueue(UUID user,Request form) {
        var existing=db.queryForList("select id from submissions where user_id=? and request_id=?",UUID.class,user,form.requestId());
        if (!existing.isEmpty()) return existing.getFirst();
        limits.consume("submission:"+user,18,60);
        if (inline) limits.consume("hosted-judge-daily",45,86400);
        int problem=catalog.id(form.slug());
        db.execute("select pg_advisory_xact_lock(2987464319)");
        existing=db.queryForList("select id from submissions where user_id=? and request_id=?",UUID.class,user,form.requestId());
        if (!existing.isEmpty()) return existing.getFirst();
        Integer waiting=db.queryForObject("""
            select count(*) from execution_jobs where not done and (not ? or next_dispatch_at>now()-interval '5 minutes')
            """,Integer.class,inline);
        if (waiting!=null&&waiting>=100) throw ApiErrors.error(HttpStatus.TOO_MANY_REQUESTS,"Judge queue is full.");
        UUID contest=null;
        if (form.contest()!=null) {
            var allowed=db.queryForList("""
                select c.id from contests c join contest_registrations r on r.contest_id=c.id
                join contest_problems p on p.contest_id=c.id
                where c.slug=? and r.user_id=? and p.problem_id=? and c.starts_at<=clock_timestamp() and c.ends_at>clock_timestamp()
                """,UUID.class,form.contest(),user,problem);
            if (allowed.isEmpty()) throw ApiErrors.error(HttpStatus.FORBIDDEN,"You need an active contest and registered entry to submit here.");
            contest=allowed.getFirst();
        }
        String custom=form.mode().equals("RUN")?form.customInput():null;
        if (form.mode().equals("RUN")&&(custom==null||custom.isBlank())) {
            custom=db.query("select input from test_cases where problem_id=? and visible order by position limit 1",(rs,i)->rs.getString(1),problem)
                .stream().findFirst().orElse("");
        }
        UUID id=UUID.randomUUID();
        db.update("""
            insert into submissions(id,user_id,problem_id,contest_id,language,source,mode,custom_input,request_id,created_at)
            values (?,?,?,?,?,?,?,?,?,clock_timestamp())
            """,id,user,problem,contest,form.language(),form.source(),form.mode(),custom,form.requestId());
        db.update("insert into execution_jobs(submission_id) values (?)",id);
        return id;
    }

    @GetMapping("/submissions")
    List<Map<String,Object>> list(Principal principal,@RequestParam(defaultValue="") String problem,
            @RequestParam(defaultValue="") String mode,
            @RequestParam(defaultValue="") String verdict,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="30") int limit) {
        return db.queryForList(SELECT + """
            where s.user_id=? and (?='' or p.slug=?) and (?='' or s.verdict=?) and (?='' or s.mode=?)
            order by s.created_at desc,s.id desc limit ? offset ?
            """,SecurityConfig.user(principal),problem,problem,verdict,verdict,mode,mode,Math.clamp(limit,1,100),Math.clamp(page,0,10_000)*(long)Math.clamp(limit,1,100));
    }

    @GetMapping("/submissions/{id}")
    Map<String,Object> detail(Principal principal,@PathVariable UUID id) {
        UUID user=SecurityConfig.user(principal);
        var submission=find(id,user);
        if (inline && judge && Set.of("QUEUED","COMPILING","RUNNING").contains(submission.get("verdict"))) {
            worker.getObject().consume(id);
            submission=find(id,user);
        }
        if ("RUN".equals(submission.get("mode"))) {
            var expected=db.query("""
                select t.expected from test_cases t join submissions s on s.problem_id=t.problem_id and s.custom_input=t.input
                where s.id=? and t.visible order by t.position limit 1
                """,(rs,i)->rs.getString(1),id).stream().findFirst();
            if (expected.isPresent()) submission.put("expectedOutput",expected.get());
        } else {
            submission.put("tested",db.queryForObject("""
                select count(*) from submission_results where submission_id=? and verdict<>'COMPILATION_ERROR'
                """,Integer.class,id));
        }
        var testResults=db.queryForList("""
            select r.position as index,r.verdict,t.input,t.expected,r.output
            from submission_results r join submissions s on s.id=r.submission_id
            join test_cases t on t.problem_id=s.problem_id and t.position=r.position
            where r.submission_id=? and t.visible and s.mode='SUBMIT' order by r.position
            """,id);
        submission.put("cases",testResults);
        return submission;
    }

    private Map<String,Object> find(UUID id,UUID user) {
        var results=db.queryForList(COLUMNS + ",s.source,s.custom_input as \"customInput\"" + FROM + "where s.id=? and s.user_id=?",id,user);
        if (results.isEmpty()) throw ApiErrors.error(HttpStatus.NOT_FOUND,"Submission not found.");
        return results.getFirst();
    }

    static String sampleExpected(JdbcTemplate db,int problem,String input) {
        return db.query("""
            select expected from test_cases where problem_id=? and visible and input=? order by position limit 1
            """,(rs,i)->rs.getString(1),problem,input).stream().findFirst().orElse(null);
    }

    private static final String COLUMNS="""
        select s.id,p.slug,p.title,s.language,s.mode,s.verdict,s.created_at as "createdAt",
        s.passed,s.total,s.runtime_ms as "runtimeMs",s.memory_kb as "memoryKb",s.output
        """;
    private static final String FROM=" from submissions s join problems p on p.id=s.problem_id ";
    private static final String SELECT=COLUMNS+FROM;
}
