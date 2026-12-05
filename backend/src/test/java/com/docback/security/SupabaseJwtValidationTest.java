package com.docback.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.config.DocBackProperties;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

class SupabaseJwtValidationTest {

    private HttpServer jwksServer;
    private ECKey signingKey;
    private RSAKey rsaSigningKey;
    private JwtDecoder decoder;

    @BeforeEach
    void setUp() throws Exception {
        signingKey = new ECKeyGenerator(Curve.P_256)
                .keyID("docback-test-es256")
                .generate();
        rsaSigningKey = new RSAKeyGenerator(2048)
                .keyID("docback-test-rs256")
                .generate();

        byte[] jwksBytes = new JWKSet(java.util.List.of(
                signingKey.toPublicJWK(),
                rsaSigningKey.toPublicJWK()))
                .toString()
                .getBytes(StandardCharsets.UTF_8);

        jwksServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        jwksServer.createContext("/auth/v1/.well-known/jwks.json", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, jwksBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(jwksBytes);
            }
        });
        jwksServer.start();

        int port = jwksServer.getAddress().getPort();
        DocBackProperties props = new DocBackProperties();
        props.getSupabase().setJwtIssuer("http://127.0.0.1:" + port + "/auth/v1");
        props.getSupabase().setJwksUri("http://127.0.0.1:" + port + "/auth/v1/.well-known/jwks.json");
        props.getSupabase().setExpectedAudience("authenticated");

        decoder = new SupabaseJwtConfig().jwtDecoder(props);
    }

    @AfterEach
    void tearDown() {
        if (jwksServer != null) {
            jwksServer.stop(0);
        }
    }

    @Test
    void acceptsValidEs256Jwt() throws Exception {
        UUID userId = UUID.randomUUID();
        String issuer = "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/auth/v1";
        String token = signToken(
                signingKey,
                userId.toString(),
                issuer,
                "authenticated",
                Instant.now().plusSeconds(300));

        Jwt decoded = decoder.decode(token);
        assertThat(decoded.getSubject()).isEqualTo(userId.toString());
    }

    @Test
    void rejectsExpiredJwt() throws Exception {
        String issuer = "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/auth/v1";
        String expired = signToken(
                signingKey,
                UUID.randomUUID().toString(),
                issuer,
                "authenticated",
                Instant.now().minusSeconds(120));

        assertThatThrownBy(() -> decoder.decode(expired)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsWrongIssuerJwt() throws Exception {
        String token = signToken(
                signingKey,
                UUID.randomUUID().toString(),
                "https://attacker.example.com/auth/v1",
                "authenticated",
                Instant.now().plusSeconds(300));

        assertThatThrownBy(() -> decoder.decode(token)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsWrongSignatureJwt() throws Exception {
        ECKey attackerKey = new ECKeyGenerator(Curve.P_256).keyID("docback-test-es256").generate();
        String issuer = "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/auth/v1";
        String forged = signToken(
                attackerKey,
                UUID.randomUUID().toString(),
                issuer,
                "authenticated",
                Instant.now().plusSeconds(300));

        assertThatThrownBy(() -> decoder.decode(forged)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsWrongAudienceJwt() throws Exception {
        String issuer = "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/auth/v1";
        String wrongAud = signToken(
                signingKey,
                UUID.randomUUID().toString(),
                issuer,
                "service_role",
                Instant.now().plusSeconds(300));

        assertThatThrownBy(() -> decoder.decode(wrongAud)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsNonUuidSubjectJwt() throws Exception {
        String issuer = "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/auth/v1";
        String badSub = signToken(
                signingKey,
                "not-a-uuid",
                issuer,
                "authenticated",
                Instant.now().plusSeconds(300));

        assertThatThrownBy(() -> decoder.decode(badSub)).isInstanceOf(JwtException.class);
    }

    @Test
    void acceptsValidRs256Jwt() throws Exception {
        UUID userId = UUID.randomUUID();
        String issuer = "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/auth/v1";
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(userId.toString())
                .issuer(issuer)
                .audience("authenticated")
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .issueTime(new Date())
                .build();

        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(rsaSigningKey.getKeyID()).type(JOSEObjectType.JWT).build(),
                claims);
        jwt.sign(new RSASSASigner(rsaSigningKey));

        Jwt decoded = decoder.decode(jwt.serialize());
        assertThat(decoded.getSubject()).isEqualTo(userId.toString());
    }

    private String signToken(ECKey key, String sub, String issuer, String audience, Instant exp) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(sub)
                .issuer(issuer)
                .audience(audience)
                .expirationTime(Date.from(exp))
                .issueTime(new Date())
                .build();

        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.ES256).keyID(key.getKeyID()).type(JOSEObjectType.JWT).build(),
                claims);
        jwt.sign(new ECDSASigner(key));
        return jwt.serialize();
    }
}
