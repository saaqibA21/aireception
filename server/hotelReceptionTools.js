import { Type } from '@google/genai';
import {
  bookHotelRoom,
  checkRoomAvailability,
  findReservations,
  listRoomTypes,
  modifyOrCancelReservation,
  requestGuestService,
} from './hotelReceptionStore.js';

export const HOTEL_RECEPTION_TOOL_DECLARATIONS = [
  {
    name: 'list_room_types',
    description:
      'List all hotel room categories, bed types, capacities, amenities, and check-in/out policies at Anbu Grand Heritage Hotel.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'check_room_availability',
    description:
      'Check available rooms for a check-in and check-out date range and number of guests.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        roomQuery: {
          type: Type.STRING,
          description:
            'Optional room type name or ID (e.g. "Deluxe AC Room", "Executive Balcony Suite", "Family Heritage Suite", "Poolside Villa").',
        },
        checkInDate: {
          type: Type.STRING,
          description: 'Check-in date in YYYY-MM-DD format, or "today" / "tomorrow".',
        },
        checkOutDate: {
          type: Type.STRING,
          description: 'Check-out date in YYYY-MM-DD format. Defaults to 1 night after check-in.',
        },
        guests: {
          type: Type.INTEGER,
          description: 'Number of guests staying.',
        },
      },
    },
  },
  {
    name: 'book_hotel_room',
    description:
      'Book a confirmed hotel room reservation after verifying availability with check_room_availability.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        guestName: { type: Type.STRING, description: 'Full name of the primary guest.' },
        phone: { type: Type.STRING, description: 'Guest phone number.' },
        roomQuery: { type: Type.STRING, description: 'Selected room category or ID.' },
        checkInDate: { type: Type.STRING, description: 'YYYY-MM-DD, "today", or "tomorrow".' },
        checkOutDate: { type: Type.STRING, description: 'YYYY-MM-DD.' },
        guests: { type: Type.INTEGER, description: 'Number of guests.' },
        specialRequests: {
          type: Type.STRING,
          description: 'Optional requests such as early check-in, airport pickup, or extra bed.',
        },
        language: { type: Type.STRING, description: 'ta, en, or ml.' },
      },
      required: ['guestName', 'phone', 'roomQuery', 'checkInDate'],
    },
  },
  {
    name: 'find_reservations',
    description:
      'Look up existing hotel reservations by phone number, reservation ID (e.g. RES-301), or guest name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phone: { type: Type.STRING },
        reservationId: { type: Type.STRING },
        guestName: { type: Type.STRING },
      },
    },
  },
  {
    name: 'modify_or_cancel_reservation',
    description:
      'Update dates or special requests for an existing reservation, or cancel it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reservationId: { type: Type.STRING, description: 'Reservation ID such as RES-301.' },
        action: {
          type: Type.STRING,
          description: '"update_dates", "update_requests", or "cancel".',
        },
        newCheckInDate: { type: Type.STRING },
        newCheckOutDate: { type: Type.STRING },
        specialRequests: { type: Type.STRING },
      },
      required: ['reservationId', 'action'],
    },
  },
  {
    name: 'request_guest_service',
    description:
      'Log a front-desk concierge, airport shuttle, wake-up call, or housekeeping request for a guest room.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reservationId: { type: Type.STRING },
        roomNumber: { type: Type.STRING, description: 'Room number, e.g. "Room 101".' },
        serviceType: {
          type: Type.STRING,
          description:
            'Requested service, e.g. "Airport Pickup", "Extra Towels", "Wake-up Call", "Room Cleaning".',
        },
        notes: { type: Type.STRING },
      },
      required: ['serviceType'],
    },
  },
];

export async function executeHotelReceptionTool(name, args = {}) {
  switch (name) {
    case 'list_room_types':
      return await listRoomTypes();
    case 'check_room_availability':
      return await checkRoomAvailability({
        roomQuery: args.roomQuery,
        checkInDate: args.checkInDate,
        checkOutDate: args.checkOutDate,
        guests: args.guests,
      });
    case 'book_hotel_room':
      return await bookHotelRoom({
        guestName: args.guestName,
        phone: args.phone,
        roomQuery: args.roomQuery,
        checkInDate: args.checkInDate,
        checkOutDate: args.checkOutDate,
        guests: args.guests,
        specialRequests: args.specialRequests,
        language: args.language,
      });
    case 'find_reservations':
      return await findReservations({
        phone: args.phone,
        reservationId: args.reservationId,
        guestName: args.guestName,
      });
    case 'modify_or_cancel_reservation':
      return await modifyOrCancelReservation({
        reservationId: args.reservationId,
        action: args.action,
        newCheckInDate: args.newCheckInDate,
        newCheckOutDate: args.newCheckOutDate,
        specialRequests: args.specialRequests,
      });
    case 'request_guest_service':
      return await requestGuestService({
        reservationId: args.reservationId,
        roomNumber: args.roomNumber,
        serviceType: args.serviceType,
        notes: args.notes,
      });
    default:
      return { success: false, error: `Unknown hotel receptionist tool: ${name}` };
  }
}
