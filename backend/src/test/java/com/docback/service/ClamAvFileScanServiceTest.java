package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.config.DocBackProperties;
import com.docback.exception.BadRequestException;
import java.io.InputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;

class ClamAvFileScanServiceTest {

    @Test
    void streamsPayloadToClamdInstreamAndHandlesCleanAndInfectedResponses() throws Exception {
        byte[] cleanPdf = "%PDF-1.7\nClean Doc".getBytes(StandardCharsets.US_ASCII);

        try (ServerSocket server = new ServerSocket(0);
             ExecutorService exec = Executors.newSingleThreadExecutor()) {
            exec.submit(() -> respondOnce(server, "stream: OK\0"));

            DocBackProperties props = new DocBackProperties();
            props.getScan().setClamavEnabled(true);
            props.getScan().setClamavHost("127.0.0.1");
            props.getScan().setClamavPort(server.getLocalPort());
            props.getScan().setClamavTimeoutMs(3000);

            ClamAvFileScanService service = new ClamAvFileScanService(props);
            FileScanService.ScanResult cleanResult = service.scan("clean.pdf", "application/pdf", cleanPdf);
            assertThat(cleanResult.clean()).isTrue();
            assertThat(cleanResult.detail()).isEqualTo("clamav-clean");

            exec.submit(() -> respondOnce(server, "stream: Win.Test.EICAR_HDB-1 FOUND\0"));
            assertThatThrownBy(() -> service.scan("infected.pdf", "application/pdf", cleanPdf))
                    .isInstanceOf(BadRequestException.class)
                    .hasMessageContaining("malware inspection");
        }
    }

    private void respondOnce(ServerSocket server, String response) {
        try (Socket client = server.accept()) {
            InputStream in = client.getInputStream();
            byte[] header = in.readNBytes(10); // "zINSTREAM\0"
            if (header.length == 10) {
                while (true) {
                    byte[] lenBytes = in.readNBytes(4);
                    if (lenBytes.length < 4) break;
                    int chunkLen = ((lenBytes[0] & 0xFF) << 24)
                            | ((lenBytes[1] & 0xFF) << 16)
                            | ((lenBytes[2] & 0xFF) << 8)
                            | (lenBytes[3] & 0xFF);
                    if (chunkLen == 0) break;
                    in.readNBytes(chunkLen);
                }
            }
            client.getOutputStream().write(response.getBytes(StandardCharsets.US_ASCII));
            client.getOutputStream().flush();
        } catch (Exception ignored) {
            // test helper cleanup
        }
    }
}
