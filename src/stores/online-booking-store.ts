'use client';

import { create } from 'zustand';
import { getLocalDb } from '@/db';
import { logger } from '@/lib/logger';
import { findFreeSpans } from '@/features/online-booking/utils/free-times';
import {
  postbox,
  POSTBOX_URL,
  PostboxError,
  type Menu,
  type StoredRequest,
} from '@/features/online-booking/utils/postbox-client';
import { makeKeys, randomCode, shopIdFor, unseal, type ClientDetails } from '@/features/online-booking/utils/seal';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useTreatmentStore } from '@/stores/treatment-store';

/** This device's side of client booking (ADR-029). Does nothing until she switches it on. */

export interface OnlineBookingConfig {
  shop_id: string;
  public_key: string;
  private_key: string;
  owner_secret: string;
  shop_name: string;
  notice_minutes: number;
  weeks_ahead: number;
  contact: string;
}

export interface BookingRequest extends Omit<StoredRequest, 'sealed'> {
  /** Null when it was locked for a different device's key. */
  details: ClientDetails | null;
}

type Choices = Pick<OnlineBookingConfig, 'shop_name' | 'notice_minutes' | 'weeks_ahead' | 'contact'>;

interface OnlineBookingState {
  config: OnlineBookingConfig | null;
  requests: BookingRequest[];
  lastSync: Date | null;
  problem: string | null;
  load: () => Promise<void>;
  turnOn: (choices: Choices, setupCode?: string) => Promise<void>;
  saveChoices: (choices: Choices) => Promise<void>;
  turnOff: () => Promise<void>;
  sync: () => Promise<void>;
  answer: (id: string, status: 'confirmed' | 'declined' | 'cancelled') => Promise<void>;
  /** Best effort: the postbox clears old requests by itself anyway. */
  forget: (ids: string[]) => Promise<void>;
}

let publishedMenu = '';
let syncing: Promise<void> | null = null;
let isSyncWanted = false;

function buildMenu(config: Choices): Menu {
  const { settings } = useSettingsStore.getState();
  return {
    name: config.shop_name,
    contact: config.contact,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    gap: settings.default_buffer,
    notice: config.notice_minutes,
    treatments: useTreatmentStore
      .getState()
      .treatments.filter((t) => t.is_active)
      .map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        minutes: t.service_duration_minutes,
        pence: Math.round(Number(t.price_default)),
      })),
    free: findFreeSpans(useCalendarStore.getState().appointments, settings, config.weeks_ahead * 7, new Date()),
  };
}

export const useOnlineBookingStore = create<OnlineBookingState>((set, get) => ({
  config: null,
  requests: [],
  lastSync: null,
  problem: null,

  load: async () => {
    if (!POSTBOX_URL) return;
    const { rows } = await getLocalDb().query('SELECT * FROM online_booking WHERE id = 1');
    set({ config: rows[0] ?? null });
  },

  turnOn: async (choices, setupCode) => {
    await useCalendarStore.getState().fetchAppointments();
    const { publicKey, privateKey } = await makeKeys();
    const config: OnlineBookingConfig = {
      ...choices,
      shop_id: await shopIdFor(publicKey),
      public_key: publicKey,
      private_key: privateKey,
      owner_secret: randomCode(),
    };
    const menu = buildMenu(config);
    await postbox.publish(config.shop_id, config.owner_secret, publicKey, menu, setupCode);
    await getLocalDb().query(
      `INSERT INTO online_booking (id, shop_id, public_key, private_key, owner_secret, shop_name, notice_minutes, weeks_ahead, contact)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8)`,
      [config.shop_id, publicKey, privateKey, config.owner_secret, config.shop_name, config.notice_minutes, config.weeks_ahead, config.contact]
    );
    publishedMenu = JSON.stringify(menu);
    set({ config, requests: [], lastSync: new Date(), problem: null });
  },

  saveChoices: async (choices) => {
    await getLocalDb().query(
      'UPDATE online_booking SET shop_name = $1, notice_minutes = $2, weeks_ahead = $3, contact = $4 WHERE id = 1',
      [choices.shop_name, choices.notice_minutes, choices.weeks_ahead, choices.contact]
    );
    const { config } = get();
    if (config) set({ config: { ...config, ...choices } });
    await get().sync();
  },

  turnOff: async () => {
    const { config } = get();
    if (!config) return;
    try {
      await postbox.close(config.shop_id, config.owner_secret);
    } catch (error) {
      // Already gone is fine. Anything else must be tried again, or the page would stay up without her.
      if (!(error instanceof PostboxError && error.code === 'not_found')) throw error;
    }
    await getLocalDb().query('DELETE FROM online_booking');
    publishedMenu = '';
    set({ config: null, requests: [], lastSync: null, problem: null });
  },

  sync: async () => {
    if (syncing) {
      isSyncWanted = true; // something changed part-way through, so go round again
      return syncing;
    }
    const run = async () => {
      const { config } = get();
      if (!config) return;
      const { shop_id: shop, owner_secret: secret, private_key: key } = config;
      try {
        await useCalendarStore.getState().fetchAppointments();
        // Free times go first, so a time she has just filled is never offered.
        const menu = buildMenu(config);
        if (JSON.stringify(menu) !== publishedMenu) {
          await postbox.publish(shop, secret, config.public_key, menu);
          publishedMenu = JSON.stringify(menu);
        }

        const { requests } = await postbox.getRequests(shop, secret);
        const { rows } = await getLocalDb().query(
          'SELECT online_request_id AS id, booking_status AS status, start_time FROM appointments WHERE online_request_id = ANY($1)',
          [requests.map((r) => r.id)]
        );
        const inDiary = new Map(rows.map((row) => [row.id as string, { status: row.status as string, start: new Date(row.start_time) }]));

        // Pass on anything she did while offline, or by cancelling in the diary.
        const waiting: StoredRequest[] = [];
        const hasMoved = (request: StoredRequest) => {
          const visit = inDiary.get(request.id);
          return visit && visit.status !== 'cancelled' && visit.start.getTime() !== Date.parse(request.start_time);
        };
        for (const request of requests) {
          const visit = inDiary.get(request.id);
          if (visit?.status === 'cancelled') await postbox.setStatus(shop, request.id, secret, 'cancelled');
          else if (visit && request.status === 'pending') await postbox.setStatus(shop, request.id, secret, 'confirmed');
          else if (request.status !== 'confirmed' && new Date(request.start_time) > new Date()) waiting.push(request);
        }
        for (const request of requests.filter((r) => r.status === 'confirmed' && hasMoved(r))) {
          await postbox.move(shop, request.id, secret, inDiary.get(request.id)!.start);
        }
        const opened = await Promise.all(
          waiting.map(async ({ sealed, ...rest }) => ({ ...rest, details: await unseal(sealed, key) }))
        );
        set({ requests: opened, lastSync: new Date(), problem: null });
      } catch (error) {
        const code = error instanceof PostboxError ? error.code : 'failed';
        if (code !== 'offline') logger.error('Online booking sync failed', { error });
        set({ problem: code });
      }
    };
    syncing = run();
    await syncing;
    syncing = null;
    if (isSyncWanted) {
      isSyncWanted = false;
      await get().sync();
    }
  },

  answer: async (id, status) => {
    const { config } = get();
    if (!config) return;
    await postbox.setStatus(config.shop_id, id, config.owner_secret, status);
    set((state) => ({ requests: state.requests.filter((r) => r.id !== id) }));
  },

  forget: async (ids) => {
    const { config } = get();
    if (!config) return;
    await Promise.allSettled(ids.map((id) => postbox.remove(config.shop_id, id, config.owner_secret)));
  },
}));
