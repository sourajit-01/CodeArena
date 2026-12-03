package dev.codearena;

import java.util.*;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
@Profile({"worker","vercel"})
@ConditionalOnProperty(name="arena.judge-enabled",havingValue="true")
class JudgeWorker {
    record Work(UUID user, int problem, String language, String source,String mode,String input,int time,int memory,String policy) {}
    record Case(int position,String input,String expected,boolean visible) {}
    record Outcome(Case test,JudgeClient.Result result,String verdict) {}
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final JudgeClient judge;
    private final LiveUpdates live;
    private final boolean inline;
    JudgeWorker(JdbcTemplate db,TransactionTemplate tx,JudgeClient judge,LiveUpdates live,
            @Value("${arena.inline-judge:false}") boolean inline) {
        this.db=db;this.tx=tx;this.judge=judge;this.live=live;this.inline=inline;
    }

    void consume(UUID id) {
        UUID claim=UUID.randomUUID();
        Integer attempt=db.query("""
            update execution_jobs set attempts=attempts+1,claim=?,lease_until=now()+interval '180 seconds'
            where submission_id=? and not done
            and (case when ? then next_dispatch_at<=now() else next_dispatch_at>now()-interval '5 minutes' end)
            and (lease_until is null or lease_until<=now()) returning attempts
            """,(rs,i)->rs.getInt(1),claim,id,inline).stream().findFirst().orElse(null);
        if (attempt==null) return;
        var work=db.query("""
            select s.user_id,s.problem_id,s.language,s.source,s.mode,s.custom_input,
                   p.time_ms,p.memory_kb as memory_limit_kb,p.judging_policy
            from submissions s join problems p on p.id=s.problem_id where s.id=?
            """,(rs,i)->new Work(rs.getObject("user_id",UUID.class),rs.getInt("problem_id"),rs.getString("language"),
                rs.getString("source"),rs.getString("mode"),rs.getString("custom_input"),rs.getInt("time_ms"),rs.getInt("memory_limit_kb"),rs.getString("judging_policy")),id)
            .stream().findFirst();
        if(work.isEmpty())return;
        if(!JudgeLanguages.supported(work.get().language())) {
            finish(id,claim,work.get(),"INTERNAL_JUDGE_ERROR",0,List.of());
            return;
        }
        try {
            if(attempt>3) throw new JudgeClient.Unavailable();
            Work w=work.get();
            boolean run="RUN".equals(w.mode());
            var tests=run?List.of(new Case(0,w.input(),Submissions.sampleExpected(db,w.problem(),w.input()),true)):db.query(
                "select position,input,expected,visible from test_cases where problem_id=? order by position",
                (rs,i)->new Case(rs.getInt(1),rs.getString(2),rs.getString(3),rs.getBoolean(4)),w.problem());
            if(tests.isEmpty()||tests.size()>10)throw new JudgeClient.Unavailable();
            progress(id,claim,w.user(),w.language().equals("python")?"RUNNING":"COMPILING");
            var results=new ArrayList<Outcome>();
            String verdict="ACCEPTED";
            for(var test:tests) {
                var result=judge.execute(w.language(),w.source(),test.input(),w.time(),w.memory(),()->progress(id,claim,w.user(),"RUNNING"));
                String caseVerdict=JudgeRules.verdictForOutput(result.verdict(),w.policy(),test.expected(),result.output());
                results.add(new Outcome(test,result,caseVerdict));
                if ("ACCEPTED".equals(verdict)) verdict=caseVerdict;
                if (!"ACCEPTED".equals(caseVerdict) && !"WRONG_ANSWER".equals(caseVerdict)) break;
            }
            finish(id,claim,w,verdict,tests.size(),results);
        } catch (JudgeClient.Unavailable ex) {
            if(attempt>=3) finish(id,claim,work.get(),"INTERNAL_JUDGE_ERROR",0,List.of());
            else {
                db.update("update execution_jobs set claim=null,lease_until=null,next_dispatch_at=now()+make_interval(secs=>?) where submission_id=? and claim=?",attempt*5,id,claim);
                db.update("""
                    update submissions set verdict='QUEUED' where id=? and finished_at is null
                    and exists(select 1 from execution_jobs where submission_id=? and claim is null)
                    """,id,id);
                publish(work.get().user(),id);
            }
        }
    }

    private void publish(UUID user,UUID id) {
        if(!inline) live.send(user,id);
    }

    private void progress(UUID id,UUID claim,UUID user,String verdict) {
        if(db.update("""
            update submissions s set verdict=? where s.id=? and s.verdict<>? and s.finished_at is null
            and exists(select 1 from execution_jobs j where j.submission_id=s.id and j.claim=? and j.lease_until>now())
            """,verdict,id,verdict,claim)==1)publish(user,id);
    }

    private void finish(UUID id,UUID claim,Work work,String verdict,int total,List<Outcome> results) {
        boolean recorded=Boolean.TRUE.equals(tx.execute(status->{
            if(db.update("update execution_jobs set done=true,claim=null,lease_until=null where submission_id=? and claim=? and not done",id,claim)!=1)
                return false;
            long time=0;int memory=0,passed=0;String output=null;
            for(var row:results) {
                var result=row.result();
                time=Math.max(time,result.runtimeMs());memory=Math.max(memory,result.memoryKb());
                if("ACCEPTED".equals(row.verdict()))passed++;
                String visible=row.test().visible()?result.output():null;
                db.update("insert into submission_results values (?,?,?,?,?,?)",id,row.test().position(),row.verdict(),visible,result.runtimeMs(),result.memoryKb());
                if("RUN".equals(work.mode()) || "COMPILATION_ERROR".equals(row.verdict())&&row.test().visible())output=visible;
            }
            db.update("""
                update submissions set verdict=?,finished_at=now(),passed=?,total=?,runtime_ms=?,memory_kb=?,output=? where id=?
                """,verdict,passed,total,results.isEmpty()?null:time,results.isEmpty()?null:memory,output,id);
            if("ACCEPTED".equals(verdict)&&"SUBMIT".equals(work.mode())) award(work.user());
            return true;
        }));
        if(recorded)publish(work.user(),id);
    }

    private void award(UUID user) {
        for(var entry:Map.of("first-accepted",1,"ten-solved",10).entrySet()) {
            var rows=db.queryForList("""
                insert into user_achievements(user_id,code)
                select ?,? where (select count(distinct problem_id) from submissions where user_id=? and mode='SUBMIT' and verdict='ACCEPTED')>=?
                on conflict do nothing returning code
                """,String.class,user,entry.getKey(),user,entry.getValue());
            if(!rows.isEmpty())db.update("""
                insert into notifications(id,user_id,body) select ?,?,'Achievement earned: '||title from achievements where code=?
                """,UUID.randomUUID(),user,entry.getKey());
        }
    }
}

@Component
@Profile("worker")
@ConditionalOnProperty(name="arena.judge-enabled",havingValue="true")
class RabbitJudgeListener {
    private final JudgeWorker worker;
    RabbitJudgeListener(JudgeWorker worker) {this.worker=worker;}

    @RabbitListener(queues=QueueConfig.JOBS)
    void consume(String id) {worker.consume(UUID.fromString(id));}
}
