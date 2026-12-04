package com.docback.service;

import com.docback.config.DocBackProperties;
import com.docback.exception.BadRequestException;
import com.docback.exception.StorageException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Production malware scanner integrating structural header screening with an external
 * ClamAV daemon ({@code clamd}) over its TCP {@code zINSTREAM} protocol.
 * Enable via {@code DOCBACK_CLAMAV_ENABLED=true} when a ClamAV sidecar/service is deployed.
 */
@Service
@ConditionalOnProperty(name = "docback.scan.clamav-enabled", havingValue = "true")
public class ClamAvFileScanService implements FileScanService {

    private static final int CHUNK_SIZE = 8192;
    private static final byte[] INSTREAM_CMD = "zINSTREAM\0".getBytes(StandardCharsets.US_ASCII);

    private final DocBackProperties properties;
    private final StructuralFileScanService structuralDelegate = new StructuralFileScanService();

    public ClamAvFileScanService(DocBackProperties properties) {
        this.properties = properties;
    }

    @Override
    public ScanResult scan(String fileName, String mimeType, byte[] bytes) {
        structuralDelegate.scan(fileName, mimeType, bytes);

        String host = properties.getScan().getClamavHost();
        int port = properties.getScan().getClamavPort();
        int timeoutMs = properties.getScan().getClamavTimeoutMs();

        String reply = sendInstream(host, port, timeoutMs, bytes);
        if (reply.contains("FOUND")) {
            throw new BadRequestException("Uploaded document failed malware inspection.");
        }
        if (!reply.contains("OK")) {
            throw new StorageException("Malware scanning daemon returned an unexpected response.");
        }
        return new ScanResult(true, "clamav-clean");
    }

    private String sendInstream(String host, int port, int timeoutMs, byte[] bytes) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            socket.setSoTimeout(timeoutMs);

            OutputStream out = socket.getOutputStream();
            out.write(INSTREAM_CMD);

            int offset = 0;
            while (offset < bytes.length) {
                int len = Math.min(CHUNK_SIZE, bytes.length - offset);
                out.write(ByteBuffer.allocate(4).putInt(len).array());
                out.write(bytes, offset, len);
                offset += len;
            }
            out.write(new byte[4]);
            out.flush();

            InputStream in = socket.getInputStream();
            ByteArrayOutputStream replyBuf = new ByteArrayOutputStream();
            byte[] buf = new byte[256];
            int read;
            while ((read = in.read(buf)) != -1) {
                replyBuf.write(buf, 0, read);
                if (replyBuf.size() > 4096) {
                    break;
                }
            }
            return replyBuf.toString(StandardCharsets.UTF_8).trim();
        } catch (IOException ex) {
            throw new StorageException("Malware scanner unavailable; upload rejected fail-closed.", ex);
        }
    }
}
