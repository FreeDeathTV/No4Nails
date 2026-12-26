import { calendarFile, type BookingDetails } from '@/features/bookings/utils/client-message';

/** Opens the share sheet with an .ics file, or downloads it where there isn't one. */
export async function shareCalendarFile(booking: BookingDetails): Promise<void> {
  const file = new File([calendarFile(booking)], 'nail-appointment.ics', { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== 'AbortError') throw error;
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
