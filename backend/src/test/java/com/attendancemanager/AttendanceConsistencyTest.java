package com.attendancemanager;

import com.attendancemanager.dto.request.AttendanceRequest;
import com.attendancemanager.dto.request.CreateSubjectRequest;
import com.attendancemanager.dto.response.SubjectResponse;
import com.attendancemanager.entity.User;
import com.attendancemanager.repository.SubjectRepository;
import com.attendancemanager.repository.UserRepository;
import com.attendancemanager.service.AttendanceService;
import com.attendancemanager.service.SubjectService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class AttendanceConsistencyTest {
    @Autowired AttendanceService attendance;
    @Autowired SubjectService subjects;
    @Autowired UserRepository users;
    @Autowired SubjectRepository subjectRepository;

    @Test
    void atomicWritesReturnFreshCountersAndCalendarRecords() {
        Long userId = users.save(User.builder().name("QA")
                .email(UUID.randomUUID() + "@example.com").build()).getId();
        CreateSubjectRequest request = new CreateSubjectRequest();
        request.setName("Testing");
        request.setRequiredPercentage(new BigDecimal("75"));
        Long subjectId = subjects.createSubject(userId, request).getId();
        int initialVersion = subjectRepository.findByIdAndUserId(subjectId, userId).orElseThrow().getVersion();

        AttendanceRequest present = mark("PRESENT");
        assertCounts(attendance.recordAttendance(subjectId, userId, present), 1, 1);
        assertTrue(subjectRepository.findByIdAndUserId(subjectId, userId).orElseThrow().getVersion() > initialVersion);
        assertCounts(attendance.recordAttendance(subjectId, userId, present), 1, 1); // Retry is idempotent
        assertCounts(attendance.recordAttendance(subjectId, userId, mark("ABSENT")), 1, 2);
        assertEquals(2, attendance.getHistory(subjectId, userId).size());
        assertEquals(2, attendance.getAllHistory(userId).size());

        assertCounts(attendance.undoLatestAttendance(subjectId, userId, "ABSENT"), 1, 1);
        assertEquals(1, attendance.getAllHistory(userId).size());
        assertEquals(1, subjects.getDashboard(userId).getTotalClasses());

        assertCounts(subjects.resetSubject(subjectId, userId), 0, 0);
        assertTrue(attendance.getAllHistory(userId).isEmpty());
    }

    private AttendanceRequest mark(String status) {
        AttendanceRequest request = new AttendanceRequest();
        request.setStatus(status);
        request.setIdempotencyKey(UUID.randomUUID().toString());
        return request;
    }

    private void assertCounts(SubjectResponse response, int attended, int total) {
        assertEquals(attended, response.getAttendedClasses());
        assertEquals(total, response.getTotalClasses());
    }
}
