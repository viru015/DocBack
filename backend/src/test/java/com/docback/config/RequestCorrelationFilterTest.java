package com.docback.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RequestCorrelationFilterTest {

    @Test
    void echoesValidCorrelationIdIntoResponseAndMdcThenCleansUp() throws Exception {
        RequestCorrelationFilter filter = new RequestCorrelationFilter();
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/health");
        req.addHeader(RequestCorrelationFilter.HEADER_NAME, "client-req.123_abc");
        MockHttpServletResponse res = new MockHttpServletResponse();
        AtomicReference<String> observedMdc = new AtomicReference<>();

        filter.doFilter(req, res, (request, response) -> observedMdc.set(MDC.get("requestId")));

        assertThat(observedMdc.get()).isEqualTo("client-req.123_abc");
        assertThat(res.getHeader(RequestCorrelationFilter.HEADER_NAME)).isEqualTo("client-req.123_abc");
        assertThat(MDC.get("requestId")).isNull();
    }

    @Test
    void replacesUnsafeOrOverlongCorrelationIdWithGeneratedSafeId() throws Exception {
        RequestCorrelationFilter filter = new RequestCorrelationFilter();
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/health");
        req.addHeader(RequestCorrelationFilter.HEADER_NAME, "bad\r\nid with spaces & <script>");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, new MockFilterChain());

        String echoed = res.getHeader(RequestCorrelationFilter.HEADER_NAME);
        assertThat(echoed).matches("^[A-Za-z0-9._-]{1,64}$");
        assertThat(echoed).doesNotContain("bad");
        assertThat(MDC.get("requestId")).isNull();
    }
}
