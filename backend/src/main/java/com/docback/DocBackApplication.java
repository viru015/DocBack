package com.docback;

import com.docback.config.DocBackProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(DocBackProperties.class)
public class DocBackApplication {

    public static void main(String[] args) {
        SpringApplication.run(DocBackApplication.class, args);
    }
}
