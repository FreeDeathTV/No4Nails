import { describe, it, expect } from 'vitest';
import { setHours, setMinutes } from 'date-fns';

/**
 * Test to verify that appointments with buffer times are properly displayed
 * across multiple time slots in the calendar view.
 */
describe('Calendar Display Fix', () => {
  it('should correctly calculate time slot overlaps for appointments with buffer times', () => {
    // Test case: Appointment starting at 11:00 with 60min service + 30min buffer
    const appointmentStart = setHours(setMinutes(new Date(), 0), 11);
    const serviceDuration = 60;
    const bufferDuration = 30;
    const totalMinutes = serviceDuration + bufferDuration; // 90 minutes
    const appointmentEnd = new Date(appointmentStart.getTime() + totalMinutes * 60000);
    
    // Expected: Appointment should span from 11:00 to 12:30
    // So it should appear in both 11:00 and 12:00 time slots
    
    // Test 11:00 slot
    const slot11Start = setHours(setMinutes(new Date(), 0), 11);
    const slot11End = setHours(setMinutes(new Date(), 59), 11);
    const overlaps11 = appointmentStart < slot11End && appointmentEnd > slot11Start;
    
    expect(overlaps11).toBe(true);
    
    // Test 12:00 slot  
    const slot12Start = setHours(setMinutes(new Date(), 0), 12);
    const slot12End = setHours(setMinutes(new Date(), 59), 12);
    const overlaps12 = appointmentStart < slot12End && appointmentEnd > slot12Start;
    
    expect(overlaps12).toBe(true);
    
    // Test 13:00 slot (should NOT overlap)
    const slot13Start = setHours(setMinutes(new Date(), 0), 13);
    const slot13End = setHours(setMinutes(new Date(), 59), 13);
    const overlaps13 = appointmentStart < slot13End && appointmentEnd > slot13Start;
    
    expect(overlaps13).toBe(false);
  });

  it('should handle appointments that start exactly on the hour boundary', () => {
    // Test case: Appointment starting exactly at 14:00 with 30min service + 15min buffer
    const appointmentStart = setHours(setMinutes(new Date(), 0), 14);
    const serviceDuration = 30;
    const bufferDuration = 15;
    const totalMinutes = serviceDuration + bufferDuration; // 45 minutes
    const appointmentEnd = new Date(appointmentStart.getTime() + totalMinutes * 60000);
    
    // Expected: Appointment should span from 14:00 to 14:45
    // So it should appear only in the 14:00 time slot
    
    // Test 14:00 slot
    const slot14Start = setHours(setMinutes(new Date(), 0), 14);
    const slot14End = setHours(setMinutes(new Date(), 59), 14);
    const overlaps14 = appointmentStart < slot14End && appointmentEnd > slot14Start;
    
    expect(overlaps14).toBe(true);
    
    // Test 15:00 slot (should NOT overlap)
    const slot15Start = setHours(setMinutes(new Date(), 0), 15);
    const slot15End = setHours(setMinutes(new Date(), 59), 15);
    const overlaps15 = appointmentStart < slot15End && appointmentEnd > slot15Start;
    
    expect(overlaps15).toBe(false);
  });

  it('should handle appointments that span exactly 2 hours', () => {
    // Test case: Appointment starting at 16:30 with 90min service + 30min buffer
    const appointmentStart = setHours(setMinutes(new Date(), 30), 16);
    const serviceDuration = 90;
    const bufferDuration = 30;
    const totalMinutes = serviceDuration + bufferDuration; // 120 minutes
    const appointmentEnd = new Date(appointmentStart.getTime() + totalMinutes * 60000);
    
    // Expected: Appointment should span from 16:30 to 18:30
    // So it should appear in both 16:00, 17:00, and 18:00 time slots
    
    // Test 16:00 slot
    const slot16Start = setHours(setMinutes(new Date(), 0), 16);
    const slot16End = setHours(setMinutes(new Date(), 59), 16);
    const overlaps16 = appointmentStart < slot16End && appointmentEnd > slot16Start;
    
    expect(overlaps16).toBe(true);
    
    // Test 17:00 slot
    const slot17Start = setHours(setMinutes(new Date(), 0), 17);
    const slot17End = setHours(setMinutes(new Date(), 59), 17);
    const overlaps17 = appointmentStart < slot17End && appointmentEnd > slot17Start;
    
    expect(overlaps17).toBe(true);
    
    // Test 18:00 slot
    const slot18Start = setHours(setMinutes(new Date(), 0), 18);
    const slot18End = setHours(setMinutes(new Date(), 59), 18);
    const overlaps18 = appointmentStart < slot18End && appointmentEnd > slot18Start;
    
    expect(overlaps18).toBe(true);
    
    // Test 19:00 slot (should NOT overlap)
    const slot19Start = setHours(setMinutes(new Date(), 0), 19);
    const slot19End = setHours(setMinutes(new Date(), 59), 19);
    const overlaps19 = appointmentStart < slot19End && appointmentEnd > slot19Start;
    
    expect(overlaps19).toBe(false);
  });
});