package com.docback.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.docback.config.DocBackProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SecurityRateLimitFilterTest {

    @Test
    void enforcesTighterRateLimitOnFileAndBackupUploadsWithRetryAfterHeader() throws Exception {
        DocBackProperties properties = new DocBackProperties();
        properties.getRateLimit().setEnabled(true);
        properties.getRateLimit().setFileRequestsPerMinute(2);
        properties.getRateLimit().setGeneralRequestsPerMinute(5);

        ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        SecurityRateLimitFilter filter = new SecurityRateLimitFilter(properties, objectMapper);

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/backups");
            req.setRemoteAddr("198.51.100.10");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(HttpStatus.OK.value());
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/documents");
        blockedReq.setRemoteAddr("198.51.100.10");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, new MockFilterChain());

        assertThat(blockedRes.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value());
        assertThat(blockedRes.getHeader("Retry-After")).isNotBlank();
        assertThat(blockedRes.getContentAsString()).contains("Too many requests");
    }
}
