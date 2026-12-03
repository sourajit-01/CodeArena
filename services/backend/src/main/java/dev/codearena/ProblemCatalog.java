package dev.codearena;

import com.fasterxml.jackson.databind.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/problems")
class ProblemCatalog {
    record Example(String input, String output) {}
    record Problem(int id,String slug,String title,String difficulty,List<String> tags,String summary,String statement,
                   String inputFormat,String outputFormat,String constraints,List<String> hints,String editorial,List<Example> examples) {}
    record Draft(@NotBlank @Pattern(regexp=JudgeLanguages.ALLOWED) String language,@NotNull @Size(max=50000) String source) {}

    private final JdbcTemplate db;
    ProblemCatalog(JdbcTemplate db) { this.db = db; }

    @GetMapping
    List<Problem> list(@RequestParam(defaultValue="") String q, @RequestParam(defaultValue="") String difficulty,
                       @RequestParam(defaultValue="") String topic, @RequestParam(defaultValue="0") int page,
                       @RequestParam(defaultValue="20") int size) {
        return db.queryForList("""
             select p.id from problems p where published
              and (?='' or p.difficulty=?)
              and (?='' or exists(select 1 from problem_tags pt join tags t on t.id=pt.tag_id where pt.problem_id=p.id and lower(t.name)=lower(?)))
              and (?='' or to_tsvector('english',p.title||' '||p.statement) @@ plainto_tsquery('english',?))
              order by p.id limit ? offset ?
             """, Integer.class, difficulty,difficulty,topic,topic,q,q, Math.clamp(size,1,100), Math.clamp(page,0,10_000)*(long)Math.clamp(size,1,100))
            .stream().map(this::byId).toList();
    }

    @GetMapping("/{slug}") Problem detail(@PathVariable String slug) { return byId(id(slug)); }

    @GetMapping("/daily")
    Problem daily() {
        var ids = db.queryForList("select id from problems where published order by id",Integer.class);
        if (ids.isEmpty()) throw ApiErrors.error(HttpStatus.NOT_FOUND,"No challenge is available.");
        return byId(ids.get(Math.floorMod(LocalDate.now(ZoneOffset.UTC).toEpochDay(), ids.size())));
    }

    @GetMapping("/bookmarks")
    List<String> bookmarks(Principal principal) {
        return db.queryForList("select p.slug from bookmarks b join problems p on p.id=b.problem_id where b.user_id=? and p.published order by p.id",
            String.class, SecurityConfig.user(principal));
    }

    @PutMapping("/{slug}/bookmark") @ResponseStatus(HttpStatus.NO_CONTENT)
    void addBookmark(@PathVariable String slug, Principal principal) {
        db.update("insert into bookmarks values (?,?) on conflict do nothing", SecurityConfig.user(principal), id(slug));
    }

    @DeleteMapping("/{slug}/bookmark") @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeBookmark(@PathVariable String slug, Principal principal) {
        db.update("delete from bookmarks where user_id=? and problem_id=?", SecurityConfig.user(principal), id(slug));
    }

    @GetMapping("/{slug}/drafts/{language}")
    Map<String,Object> draft(@PathVariable String slug,@PathVariable String language,Principal principal) {
        var rows = db.queryForList("select source,updated_at from code_drafts where user_id=? and problem_id=? and language=?",
            SecurityConfig.user(principal),id(slug),language);
        return rows.isEmpty() ? Map.of() : rows.getFirst();
    }

    @GetMapping("/drafts/recent")
    Map<String,Object> recentDraft(Principal principal) {
        return db.queryForList("""
            select p.slug,p.title,d.language,d.updated_at as "updatedAt"
            from code_drafts d join problems p on p.id=d.problem_id
            where d.user_id=? and p.published and d.language in ('c','cpp','java','python')
            order by d.updated_at desc,d.problem_id,d.language limit 1
            """,SecurityConfig.user(principal)).stream().findFirst().orElse(Map.of());
    }

    @PutMapping("/{slug}/drafts") @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@PathVariable String slug,@Valid @RequestBody Draft form,Principal principal) {
        db.update("""
            insert into code_drafts(user_id,problem_id,language,source) values (?,?,?,?)
            on conflict(user_id,problem_id,language) do update set source=excluded.source,updated_at=now()
            """,SecurityConfig.user(principal),id(slug),form.language(),form.source());
    }

    int id(String slug) {
        var ids = db.queryForList("select id from problems where slug=? and published", Integer.class, slug);
        if (ids.isEmpty()) throw ApiErrors.error(HttpStatus.NOT_FOUND, "Problem not found.");
        return ids.getFirst();
    }

    private Problem byId(int id) {
        var tags = db.queryForList("select t.name from tags t join problem_tags p on p.tag_id=t.id where p.problem_id=? order by t.id", String.class,id);
        var hints = db.queryForList("select body from hints where problem_id=? order by level",String.class,id);
        var examples = db.query("select input,expected from test_cases where problem_id=? and visible order by position",
            (rs,i)->new Example(rs.getString("input"),rs.getString("expected")),id);
        return db.queryForObject("""
            select p.*,coalesce(e.body,'') editorial from problems p left join editorials e on e.problem_id=p.id where p.id=? and p.published
            """,(rs,i)->new Problem(id,rs.getString("slug"),rs.getString("title"),rs.getString("difficulty"),tags,rs.getString("summary"),
            rs.getString("statement"),rs.getString("input_format"),rs.getString("output_format"),rs.getString("constraints_text"),hints,
            rs.getString("editorial"),examples),id);
    }
}

@Component
class SeedCatalog implements ApplicationRunner {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    SeedCatalog(JdbcTemplate db,ObjectMapper json) { this.db=db;this.json=json; }

    @Override @Transactional
    public void run(ApplicationArguments args) throws Exception {
        try (var resource = new ClassPathResource("problems.json").getInputStream()) {
            for (var problem : json.readTree(resource)) {
                var inserted = db.queryForList("""
                    insert into problems(slug,title,difficulty,summary,statement,input_format,output_format,constraints_text,published)
                    values (?,?,?,?,?,?,?,?,true) on conflict(slug) do nothing returning id
                    """,Integer.class, value(problem,"slug"),value(problem,"title"),value(problem,"difficulty"),value(problem,"summary"),
                    value(problem,"statement"),value(problem,"inputFormat"),value(problem,"outputFormat"),value(problem,"constraints"));
                if (inserted.isEmpty()) continue;
                int id=inserted.getFirst(), index=0;
                for (var tag:problem.get("tags")) {
                    db.update("insert into tags(name) values (?) on conflict do nothing",tag.asText());
                    db.update("insert into problem_tags select ?,id from tags where name=?",id,tag.asText());
                }
                for (var test:problem.get("tests")) {
                    db.update("insert into test_cases values (?,?,?,?,?)",id,index,value(test,"input"),value(test,"output"),index==0);
                    index++;
                }
                index=1;
                for (var hint:problem.get("hints")) db.update("insert into hints values (?,?,?)",id,index++,hint.asText());
                db.update("insert into editorials values (?,?)",id,value(problem,"editorial"));
                db.update("insert into reference_solutions values (?,'python',?)",id,value(problem,"reference"));
            }
        }
    }
    private static String value(JsonNode node,String key) { return node.get(key).asText(); }
}
