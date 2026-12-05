import { Type } from '@google/genai';
import {
  bookAppointment,
  cancelAppointment,
  checkAvailability,
  findAppointments,
  listDoctors,
  rescheduleAppointment,
} from './clinicStore.js';

export const CLINIC_TOOL_DECLARATIONS = [
  {
    name: 'list_doctors',
    description:
      'List all doctors at Kaveri Care Medical & Dental Clinic along with their specialties, spoken languages, and consultation fees.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'check_availability',
    description:
      'Check available appointment time slots for a doctor or medical specialty on a specific date.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctorQuery: {
          type: Type.STRING,
          description:
            'Doctor name, ID, or medical specialty (e.g. "Dr. Kavitha", "Dental", "Pediatrics", "Orthopedics"). Leave empty to check all doctors.',
        },
        date: {
          type: Type.STRING,
          description:
            'Date in YYYY-MM-DD format, or "today" / "tomorrow". Defaults to today.',
        },
      },
    },
  },
  {
    name: 'book_appointment',
    description:
      'Book a confirmed clinic appointment for a patient after verifying an open slot with check_availability.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        patientName: {
          type: Type.STRING,
          description: 'Full name of the patient.',
        },
        phone: {
          type: Type.STRING,
          description: 'Patient contact phone number (digits).',
        },
        doctorQuery: {
          type: Type.STRING,
          description: 'Doctor name, doctor ID, or specialty.',
        },
        date: {
          type: Type.STRING,
          description: 'Appointment date in YYYY-MM-DD format, or "today" / "tomorrow".',
        },
        time: {
          type: Type.STRING,
          description: 'Appointment time slot, e.g. "10:30" or "4:00 PM".',
        },
        reason: {
          type: Type.STRING,
          description: 'Brief reason or symptoms for the visit.',
        },
        language: {
          type: Type.STRING,
          description: 'Preferred language code: "ta" (Tamil), "en" (English), or "ml" (Malayalam).',
        },
      },
      required: ['patientName', 'phone', 'doctorQuery', 'date', 'time'],
    },
  },
  {
    name: 'find_appointments',
    description:
      'Search existing appointments by patient phone number, appointment ID (e.g. APT-1001), or patient name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phone: {
          type: Type.STRING,
          description: 'Patient phone number.',
        },
        appointmentId: {
          type: Type.STRING,
          description: 'Appointment ID such as APT-1001.',
        },
        patientName: {
          type: Type.STRING,
          description: 'Patient name.',
        },
      },
    },
  },
  {
    name: 'reschedule_appointment',
    description: 'Reschedule an existing confirmed appointment to a new date and time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointmentId: {
          type: Type.STRING,
          description: 'Existing appointment ID (e.g. APT-1001).',
        },
        newDate: {
          type: Type.STRING,
          description: 'New date in YYYY-MM-DD format, or "today" / "tomorrow".',
        },
        newTime: {
          type: Type.STRING,
          description: 'New time slot, e.g. "11:00" or "5:30 PM".',
        },
      },
      required: ['appointmentId', 'newTime'],
    },
  },
  {
    name: 'cancel_appointment',
    description: 'Cancel an existing appointment by appointment ID or patient phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointmentId: {
          type: Type.STRING,
          description: 'Appointment ID (e.g. APT-1001).',
        },
        phone: {
          type: Type.STRING,
          description: 'Patient phone number if appointment ID is not known.',
        },
      },
    },
  },
];

export async function executeClinicTool(name, args = {}) {
  switch (name) {
    case 'list_doctors':
      return { doctors: await listDoctors() };
    case 'check_availability':
      return await checkAvailability({
        doctorQuery: args.doctorQuery,
        date: args.date,
      });
    case 'book_appointment':
      return await bookAppointment({
        patientName: args.patientName,
        phone: args.phone,
        doctorQuery: args.doctorQuery,
        date: args.date,
        time: args.time,
        reason: args.reason,
        language: args.language,
      });
    case 'find_appointments':
      return await findAppointments({
        phone: args.phone,
        appointmentId: args.appointmentId,
        patientName: args.patientName,
      });
    case 'reschedule_appointment':
      return await rescheduleAppointment({
        appointmentId: args.appointmentId,
        newDate: args.newDate,
        newTime: args.newTime,
      });
    case 'cancel_appointment':
      return await cancelAppointment({
        appointmentId: args.appointmentId,
        phone: args.phone,
      });
    default:
      return { success: false, error: `Unknown tool: ${name}` };
  }
}
