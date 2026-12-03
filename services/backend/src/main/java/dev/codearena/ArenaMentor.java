package dev.codearena;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.security.Principal;
import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.*;

@RestController
@RequestMapping("/api/v1/ai")
class ArenaMentor {
    record Question(@NotBlank @Size(max=3000) String prompt,@Min(1) @Max(4) int level) {}
    record Answer(String answer,String nextStep,String complexityEstimate) {
        boolean valid(){return answer!=null&&!answer.isBlank()&&answer.length()<=3000&&nextStep!=null&&!nextStep.isBlank()&&nextStep.length()<=500
            &&(complexityEstimate==null||complexityEstimate.length()<=250);}
    }
    private final Community community;
    private final Limits limits;
    private final JdbcTemplate db;
    private final String base,key;
    private final RestClient http;
    ArenaMentor(Community community,Limits limits,JdbcTemplate db,@Value("${arena.ai-url}") String base,@Value("${arena.ai-key}") String key){
        this.community=community;this.limits=limits;this.db=db;this.base=base.replaceAll("/+$","");this.key=key;
        var factory=new JdkClientHttpRequestFactory(java.net.http.HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
        factory.setReadTimeout(Duration.ofSeconds(18));
        this.http=RestClient.builder().requestFactory(factory).build();
    }

    @PostMapping("/hints") Answer prompt(@Valid @RequestBody Question form,Principal principal){
        community.guard(principal);
        if(base.isBlank()||key.isBlank())throw ApiErrors.error(HttpStatus.SERVICE_UNAVAILABLE,"ArenaAI is unavailable on this deployment.");
        var user=SecurityConfig.user(principal);
        limits.consume("ai-hour:"+user,20,3600);
        limits.consume("ai-day:"+user,60,86400);
        try{
            var answer=http.post().uri(URI.create(base+"/hints")).header("X-Arena-Internal",key).body(form)
                .retrieve().body(Answer.class);
            if(answer==null||!answer.valid())throw new RestClientException("Invalid assistant output.");
            log(user,form.level(),"SUCCESS");
            return answer;
        }catch(RestClientException ex){
            log(user,form.level(),"FAILED");
            throw ApiErrors.error(HttpStatus.BAD_GATEWAY,"ArenaAI could not answer this request. Try again in a moment.");
        }
    }
    private void log(UUID user,int level,String outcome){
        db.update("insert into ai_usage(id,user_id,hint_level,outcome) values (?,?,?,?)",UUID.randomUUID(),user,level,outcome);
    }
}
