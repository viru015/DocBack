package com.docback.repository;

import com.docback.entity.Reminder;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReminderRepository extends JpaRepository<Reminder, UUID> {

    List<Reminder> findAllByUserIdOrderByDueAtAsc(UUID userId);

    Optional<Reminder> findByIdAndUserId(UUID id, UUID userId);
}
