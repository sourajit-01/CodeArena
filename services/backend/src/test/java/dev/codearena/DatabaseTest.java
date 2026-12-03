package dev.codearena;

import static org.junit.jupiter.api.Assertions.*;
import java.sql.Timestamp;
import java.security.Principal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.context.support.DependencyInjectionTestExecutionListener;
import org.springframework.test.context.transaction.TransactionalTestExecutionListener;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker=true)
class DatabaseTest extends DatabaseAssertions {
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>("postgres:17-alpine");
    @DynamicPropertySource static void postgres(DynamicPropertyRegistry registry){
        registry.add("spring.datasource.url",POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username",POSTGRES::getUsername);
        registry.add("spring.datasource.password",POSTGRES::getPassword);
    }
}

@EnabledIfEnvironmentVariable(named="ARENA_TEST_JDBC_URL",matches="jdbc:postgresql:.+")
class LocalDatabaseTest extends DatabaseAssertions {
    @DynamicPropertySource static void postgres(DynamicPropertyRegistry registry){
        registry.add("spring.datasource.url",()->System.getenv("ARENA_TEST_JDBC_URL"));
        registry.add("spring.datasource.username",()->System.getenv().getOrDefault("ARENA_TEST_DB_USER","arena"));
        registry.add("spring.datasource.password",()->System.getenv().getOrDefault("ARENA_TEST_DB_PASSWORD",""));
    }
}

@SpringBootTest(properties={"arena.jwt-secret=integration-test-secret-only-32-bytes","arena.live-enabled=false"})
@TestExecutionListeners({DependencyInjectionTestExecutionListener.class,TransactionalTestExecutionListener.class})
abstract class DatabaseAssertions {
    @Autowired JdbcTemplate db;
    @Autowired ProblemCatalog catalog;
    @Autowired Practice practice;
    @Autowired Submissions submissions;

    @Test void publicProblemsExposeVisibleCasesOnly(){
        int id=catalog.id("signal-pair");
        assertEquals(1,catalog.detail("signal-pair").examples().size());
        assertEquals(2,db.queryForObject("select count(*) from test_cases where problem_id=? and not visible",Integer.class,id));
        assertEquals(100,catalog.list("","","",0,100).size());
    }

    @Test @Transactional void studyListNotesStayWithTheirOwner() {
        UUID owner = testUser(), other = testUser();
        Principal ownerPrincipal = owner::toString, otherPrincipal = other::toString;
        UUID list = (UUID) practice.create(ownerPrincipal, new Practice.ListName("Review list")).get("id");
        catalog.addBookmark("signal-pair", ownerPrincipal);
        practice.save(ownerPrincipal,list,"signal-pair",new Practice.Notes("Try a map."));
        assertEquals("Try a map.",practice.items(ownerPrincipal,list).getFirst().get("notes"));
        assertEquals(404,assertThrows(ResponseStatusException.class, () -> practice.items(otherPrincipal,list)).getStatusCode().value());
        assertThrows(ResponseStatusException.class, () -> practice.save(otherPrincipal,list,"signal-pair",new Practice.Notes("replace")));
    }

    @Test @Transactional void submissionHistoryKeepsComparisonAndHiddenOutputPrivate() {
        UUID owner = testUser(), other = testUser();
        int problem = catalog.id("signal-pair");
        Instant now = Instant.now();
        insert(owner,null,problem,"WRONG_ANSWER",now.minusSeconds(90));
        insert(owner,null,problem,"ACCEPTED",now.minusSeconds(30));
        insert(other,null,problem,"ACCEPTED",now.minusSeconds(5));
        var attempts = submissions.list(owner::toString,"signal-pair","SUBMIT","",0,2);
        assertEquals("ACCEPTED",attempts.get(0).get("verdict"));
        assertEquals("WRONG_ANSWER",attempts.get(1).get("verdict"));
        UUID attempt = (UUID) attempts.get(1).get("id");
        db.update("insert into submission_results(submission_id,position,verdict,output) values (?,0,'WRONG_ANSWER','visible'),(?,1,'WRONG_ANSWER','secret')",attempt,attempt);
        var visible = (java.util.List<?>) submissions.detail(owner::toString,attempt).get("cases");
        assertEquals(1,visible.size());
        assertFalse(visible.toString().contains("secret"));
        assertThrows(ResponseStatusException.class, () -> submissions.detail(other::toString,attempt));
    }

    private UUID testUser() {
        UUID id = UUID.randomUUID();
        String name = "test_" + id.toString().substring(0,8);
        db.update("insert into users(id,username,email,password_hash) values (?,?,?,'unused')",id,name,name + "@example.test");
        return id;
    }

    @Test @Transactional void contestFreezeHidesLaterSolveAndUsesEarlierWrongAnswer(){
        UUID user=UUID.randomUUID(),contest=UUID.randomUUID();
        Instant now=Instant.now();
        int problem=catalog.id("signal-pair");
        db.update("insert into users(id,username,email,password_hash) values (?,'contest_fixture','fixture@example.test','unused')",user);
        db.update("""
          insert into contests(id,slug,title,description,starts_at,ends_at,freeze_at)
          values (?,'fixture','Fixture','Fixture',?,?,?)
          """,contest,Timestamp.from(now.minusSeconds(3600)),Timestamp.from(now.plusSeconds(3600)),Timestamp.from(now.minusSeconds(900)));
        insert(user,contest,problem,"WRONG_ANSWER",now.minusSeconds(3000));
        insert(user,contest,problem,"ACCEPTED",now.minusSeconds(600));
        assertTrue(db.queryForList(Contests.SCORING,contest).isEmpty());
        db.update("update contests set freeze_at=null where id=?",contest);
        assertEquals(70L,((Number)db.queryForMap(Contests.SCORING,contest).get("total")).longValue());
    }
    private void insert(UUID user,UUID contest,int problem,String verdict,Instant at){
        db.update("""
          insert into submissions(id,user_id,contest_id,problem_id,language,source,mode,verdict,created_at,request_id)
          values (?,?,?,?,'python','fixture','SUBMIT',?,?,?)
          """,UUID.randomUUID(),user,contest,problem,verdict,Timestamp.from(at),UUID.randomUUID());
    }
}
