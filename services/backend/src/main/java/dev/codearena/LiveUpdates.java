package dev.codearena;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.*;
import org.springframework.http.server.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Component
class LiveUpdates {
    static final String CHANNEL="arena:submission-events";
    private final StringRedisTemplate redis;
    LiveUpdates(StringRedisTemplate redis){this.redis=redis;}

    void send(UUID user,UUID job){
        try {redis.convertAndSend(CHANNEL,user+":"+job);}
        catch(org.springframework.dao.DataAccessException ignored){ /* The HTTP status endpoint is the fallback. */ }
    }
}

@Configuration
@EnableWebSocket
@Profile("!worker")
@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name="arena.live-enabled",havingValue="true",matchIfMissing=true)
class SocketConfig implements WebSocketConfigurer {
    private final ArenaSocket handler;
    private final JwtDecoder decoder;
    private final JdbcTemplate db;
    private final String origin;
    SocketConfig(ArenaSocket handler,JwtDecoder decoder,JdbcTemplate db,@Value("${arena.origin}") String origin){
        this.handler=handler;this.decoder=decoder;this.db=db;this.origin=origin;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry){
        registry.addHandler(handler,"/api/v1/live").setAllowedOrigins(origin).addInterceptors(new HandshakeInterceptor(){
            @Override public boolean beforeHandshake(ServerHttpRequest req,ServerHttpResponse res,WebSocketHandler ws,java.util.Map<String,Object> attrs){
                if(!(req instanceof ServletServerHttpRequest servlet))return false;
                try{
                    String raw=SecurityConfig.cookie(servlet.getServletRequest(),"arena_access");
                    if(raw==null)return false;
                    var jwt=decoder.decode(raw);
                    SecurityConfig.authenticate(db,jwt);
                    attrs.put("user",UUID.fromString(jwt.getSubject()));
                    attrs.put("session",UUID.fromString(jwt.getClaimAsString("sid")));
                    attrs.put("expires",jwt.getExpiresAt());
                    return true;
                }catch(RuntimeException ex){return false;}
            }
            @Override public void afterHandshake(ServerHttpRequest req,ServerHttpResponse res,WebSocketHandler ws,Exception ex){}
        });
    }

    @Bean RedisMessageListenerContainer subscriptionListener(RedisConnectionFactory factory){
        var container=new RedisMessageListenerContainer();
        container.setConnectionFactory(factory);
        container.setErrorHandler(error->{});
        container.addMessageListener((message,pattern)->handler.receive(new String(message.getBody(),java.nio.charset.StandardCharsets.UTF_8)),new ChannelTopic(LiveUpdates.CHANNEL));
        return container;
    }
}

@Component
@Profile("!worker")
class ArenaSocket extends TextWebSocketHandler{
    private final JdbcTemplate db;
    private final ConcurrentMap<String,WebSocketSession> sessions=new ConcurrentHashMap<>();
    ArenaSocket(JdbcTemplate db){this.db=db;}
    @Override public void afterConnectionEstablished(WebSocketSession session)throws Exception{
        if(sessions.size()>=5000){session.close(CloseStatus.POLICY_VIOLATION);return;}
        var user=session.getAttributes().get("user");
        if(sessions.values().stream().filter(s->user.equals(s.getAttributes().get("user"))).count()>=5){
            session.close(CloseStatus.POLICY_VIOLATION);return;
        }
        sessions.put(session.getId(),session);
    }
    @Override public void afterConnectionClosed(WebSocketSession session,CloseStatus status){sessions.remove(session.getId());}
    @Scheduled(fixedDelay=20000) void removeExpired(){
        var now=Instant.now();
        sessions.values().forEach(session->{if(!((Instant)session.getAttributes().get("expires")).isAfter(now))close(session);});
    }
    void receive(String event){
        String[] fields=event.split(":",2);
        if(fields.length!=2)return;
        UUID user,job;
        try{user=UUID.fromString(fields[0]);job=UUID.fromString(fields[1]);}catch(IllegalArgumentException ex){return;}
        for(var session:sessions.values()){
            if(!user.equals(session.getAttributes().get("user")))continue;
            if(!((Instant)session.getAttributes().get("expires")).isAfter(Instant.now()) || !Boolean.TRUE.equals(db.queryForObject(
              "select exists(select 1 from sessions where id=? and user_id=? and expires_at>now())",
              Boolean.class,session.getAttributes().get("session"),user))){close(session);continue;}
            try{synchronized(session){if(session.isOpen())session.sendMessage(new TextMessage("{\"submissionId\":\""+job+"\"}"));}}
            catch(java.io.IOException ex){close(session);}
        }
    }
    private void close(WebSocketSession session){
        sessions.remove(session.getId());
        try{session.close(CloseStatus.POLICY_VIOLATION);}catch(java.io.IOException ignored){}
    }
}
