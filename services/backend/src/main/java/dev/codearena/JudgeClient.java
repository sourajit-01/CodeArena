package dev.codearena;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Profile({"worker","vercel"})
@Component
@ConditionalOnProperty(name="arena.judge-enabled",havingValue="true")
class JudgeClient {
    record Result(String verdict, String output, long runtimeMs, int memoryKb) {}
    static final class Unavailable extends RuntimeException {
        Unavailable() { super("Judge infrastructure unavailable"); }
    }
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();
    private final ObjectMapper json;
    private final String base, key;
    private final Map<String,Integer> ids;
    private final boolean inline;

    JudgeClient(ObjectMapper json,@Value("${arena.judge-url}") String base,@Value("${arena.judge-key}") String key,
                @Value("${ARENA_JUDGE_PYTHON_ID:71}") int python,@Value("${ARENA_JUDGE_CPP_ID:54}") int cpp,
                @Value("${ARENA_JUDGE_C_ID:50}") int c,@Value("${ARENA_JUDGE_JAVA_ID:62}") int java,
                @Value("${arena.inline-judge:false}") boolean inline) {
        this.json=json;this.base=base.replaceAll("/+$","");this.key=key;this.ids=Map.of("python",python,"cpp",cpp,"c",c,"java",java);
        this.inline=inline;
        URI uri=URI.create(this.base);
        if (!"https".equals(uri.getScheme()) || uri.getHost()==null || uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null || key.isBlank())
            throw new IllegalArgumentException("The enabled worker requires an authenticated HTTPS judge endpoint");
    }

    Result execute(String language,String source,String input,int time,int memory,Runnable onRunning) {
        try {
            if (inline) return executeHosted(language,source,input,time,memory,onRunning);
            String payload=json.writeValueAsString(Map.of(
                "language_id",ids.get(language),"source_code",encode(source),"stdin",encode(input),
                "cpu_time_limit",time/1000.0,"wall_time_limit",Math.min(6,time/1000.0+2),
                "cpu_extra_time",0.1,"memory_limit",memory,"enable_network",false,
                "max_processes_and_or_threads",16,"max_file_size",64));
            var started=exchange(request("/submissions?base64_encoded=true&wait=false").POST(HttpRequest.BodyPublishers.ofString(payload)).build());
            String token=started.path("token").asText();
            if (!token.matches("[a-zA-Z0-9-]{16,100}")) throw new Unavailable();
            long deadline=System.nanoTime()+Duration.ofSeconds(9).toNanos();
            boolean running=false;
            do {
                var result=exchange(request("/submissions/"+token+"?base64_encoded=true&fields=status_id,stdout,stderr,compile_output,message,time,memory").GET().build());
                int status=result.path("status_id").asInt();
                if (status!=1&&status!=2) {
                    String diagnostics=decode(result.path("message").asText(""))+" "+decode(result.path("stderr").asText(""));
                    String verdict=JudgeRules.sandboxVerdict(status,diagnostics);
                    if ("INTERNAL_JUDGE_ERROR".equals(verdict)) throw new Unavailable();
                    String output=switch(verdict){
                        case "COMPILATION_ERROR" -> decode(result.path("compile_output").asText(""));
                        case "ACCEPTED","WRONG_ANSWER" -> decode(result.path("stdout").asText(""));
                        default -> decode(result.path("stderr").asText(""));
                    };
                    if (output.length()>65_536) return new Result("OUTPUT_LIMIT_EXCEEDED","",0,0);
                    return new Result(verdict,output,Math.round(result.path("time").asDouble()*1000),result.path("memory").asInt());
                }
                if (status==2&&!running) { running=true;onRunning.run(); }
                Thread.sleep(250);
            } while (System.nanoTime()<deadline);
        } catch (InterruptedException ex) {Thread.currentThread().interrupt();}
          catch (IOException | IllegalArgumentException ex) {throw new Unavailable();}
        throw new Unavailable();
    }

    private Result executeHosted(String language,String source,String input,int time,int memory,Runnable onRunning)
            throws IOException,InterruptedException {
        String payload=json.writeValueAsString(Map.of(
            "language",language,"source",source,"input",input,"timeLimitMs",time,"memoryLimitKb",memory));
        onRunning.run();
        var request=HttpRequest.newBuilder(URI.create(base)).timeout(Duration.ofSeconds(30))
            .header("Content-Type","application/json").header("X-Auth-Token",key)
            .POST(HttpRequest.BodyPublishers.ofString(payload)).build();
        var response=exchange(request,30_000);
        String verdict=JudgeRules.sandboxVerdict(response.path("statusId").asInt(),response.path("output").asText());
        if ("INTERNAL_JUDGE_ERROR".equals(verdict)) throw new Unavailable();
        String output=response.path("output").asText().replace("\u0000","");
        return new Result(verdict,output,response.path("runtimeMs").asLong(),0);
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create(base+path)).timeout(Duration.ofSeconds(4)).header("Content-Type","application/json").header("X-Auth-Token",key);
    }
    private JsonNode exchange(HttpRequest request) throws IOException, InterruptedException {
        return exchange(request,4500);
    }
    private JsonNode exchange(HttpRequest request,long timeoutMs) throws IOException, InterruptedException {
        var future=http.sendAsync(request,ignored->new BoundedBody());
        try {
            var response=future.get(timeoutMs,TimeUnit.MILLISECONDS);
            if(response.statusCode()<200||response.statusCode()>=300) throw new Unavailable();
            return json.readTree(response.body());
        }catch(ExecutionException|TimeoutException ex){
            throw new Unavailable();
        }finally{
            if(!future.isDone())future.cancel(true);
        }
    }
    private static final class BoundedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final CompletableFuture<byte[]> body=new CompletableFuture<>();
        private final ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        private Flow.Subscription subscription;
        @Override public CompletionStage<byte[]> getBody(){return body;}
        @Override public void onSubscribe(Flow.Subscription value){subscription=value;value.request(1);}
        @Override public void onNext(List<ByteBuffer> buffers){
            for(var buffer:buffers){
                if(bytes.size()+buffer.remaining()>320_000){subscription.cancel();body.completeExceptionally(new Unavailable());return;}
                byte[] chunk=new byte[buffer.remaining()];
                buffer.get(chunk);
                bytes.writeBytes(chunk);
            }
            subscription.request(1);
        }
        @Override public void onError(Throwable error){body.completeExceptionally(error);}
        @Override public void onComplete(){body.complete(bytes.toByteArray());}
    }
    private static String encode(String input) {return Base64.getEncoder().encodeToString(input.getBytes(StandardCharsets.UTF_8));}
    private static String decode(String input) {
        return input.isEmpty()?"":new String(Base64.getMimeDecoder().decode(input),StandardCharsets.UTF_8).replace("\u0000","");
    }
}
