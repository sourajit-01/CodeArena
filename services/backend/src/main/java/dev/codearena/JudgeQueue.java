package dev.codearena;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Configuration
class QueueConfig {
    static final String JOBS="arena.judge.jobs";
    static final String DEAD="arena.judge.dead";
    @Bean Queue judgeJobs() {return QueueBuilder.durable(JOBS).deadLetterExchange("").deadLetterRoutingKey(DEAD).build();}
    @Bean Queue deadJobs() {return QueueBuilder.durable(DEAD).build();}
}

@Component
@Profile("!worker & !vercel")
@ConditionalOnProperty(name="arena.judge-enabled",havingValue="true")
class JudgeQueue {
    private static final Logger log=LoggerFactory.getLogger(JudgeQueue.class);
    private final JdbcTemplate db;
    private final RabbitTemplate rabbit;
    JudgeQueue(JdbcTemplate db,RabbitTemplate rabbit){this.db=db;this.rabbit=rabbit;}

    @Scheduled(fixedDelay=1000)
    void dispatch() {
        var ids=db.queryForList("""
            update execution_jobs set next_dispatch_at=now()+interval '20 seconds' where submission_id in (
                select submission_id from execution_jobs where not done and next_dispatch_at<=now()
                 and (lease_until is null or lease_until<=now())
                order by next_dispatch_at limit 8 for update skip locked
            ) returning submission_id
            """,UUID.class);
        for (var id:ids) {
            try {
                var correlation=new CorrelationData(id.toString());
                rabbit.convertAndSend("",QueueConfig.JOBS,id.toString(),correlation);
                if (!correlation.getFuture().get(2,TimeUnit.SECONDS).isAck() || correlation.getReturned()!=null)
                    log.warn("Judge job {} awaits another dispatch",id);
            } catch (Exception ex) {
                if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
                log.warn("Judge dispatch paused at {}", Instant.now());
                return;
            }
        }
    }
}
