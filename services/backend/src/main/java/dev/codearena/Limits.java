package dev.codearena;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Component
class Limits {
    private final JdbcTemplate db;
    Limits(JdbcTemplate db) { this.db = db; }

    @Transactional(propagation=Propagation.REQUIRES_NEW,noRollbackFor=ResponseStatusException.class)
    public void consume(String key, int limit, int seconds) {
        var used = db.queryForObject("""
            insert into rate_buckets(key,used,ends_at) values (?,1,now()+make_interval(secs=>?))
            on conflict(key) do update set
              used=case when rate_buckets.ends_at<=now() then 1 else least(rate_buckets.used+1,1000000) end,
              ends_at=case when rate_buckets.ends_at<=now() then excluded.ends_at else rate_buckets.ends_at end
            returning used
            """, Integer.class, key, seconds);
        if (used != null && used > limit) throw ApiErrors.error(HttpStatus.TOO_MANY_REQUESTS, "Request limit reached. Try again later.");
    }

    @Scheduled(fixedDelay = 3_600_000)
    void clean() { db.update("delete from rate_buckets where ends_at < now() - interval '1 hour'"); }
}
