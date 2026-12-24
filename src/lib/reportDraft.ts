import type { InheritedLocationResult } from './location';
import type { IssueType } from './types';

export type LandmarkSource = 'empty' | 'auto' | 'user';

export interface ReportDraftSnapshot {
  selectedType: IssueType | null;
  title: string;
  description: string;
  photoData: string;
  place: string;
  landmarkSource: LandmarkSource;
  city: string;
  area: string;
  lat: number;
  lon: number;
}

export interface ModalOpenResolution {
  selectedType: IssueType | null;
  title: string;
  description: string;
  photoData: string;
  place: string;
  landmarkSource: LandmarkSource;
  city: string;
  area: string;
  lat: number;
  lon: number;
  needsCityConfirmation: boolean;
  conflictNotice: string;
  candidateCities: string[];
  restoredDraft: boolean;
}

/**
 * Updates the landmark ("place") field when location changes via city switch,
 * area search, map pin click/drag, or GPS:
 * - Preserves user-entered text (`landmarkSource === 'user'`).
 * - Replaces or clears stale auto-filled landmarks (`landmarkSource === 'auto'` or `'empty'`).
 */
export function resolveLandmarkOnLocationChange(params: {
  currentPlace: string;
  landmarkSource: LandmarkSource;
  incomingLandmark?: string | null;
}): { place: string; landmarkSource: LandmarkSource } {
  if (params.landmarkSource === 'user' && params.currentPlace.trim()) {
    return { place: params.currentPlace, landmarkSource: 'user' };
  }
  const incoming = (params.incomingLandmark ?? '').trim();
  if (incoming) {
    return { place: incoming, landmarkSource: 'auto' };
  }
  return { place: '', landmarkSource: 'empty' };
}

/**
 * Only user-entered content counts as a retained draft.
 * Auto-filled map landmarks or city switches alone do NOT lock in a draft.
 */
export function hasMeaningfulUserDraft(draft: {
  title: string;
  description: string;
  photoData: string;
  place: string;
  landmarkSource: LandmarkSource;
}): boolean {
  return Boolean(
    draft.title.trim() ||
      draft.description.trim() ||
      draft.photoData ||
      (draft.landmarkSource === 'user' && draft.place.trim())
  );
}

/**
 * Resolves the state of ReportModal whenever it opens:
 * - Explicit `initialType` (e.g. Emergency help -> Fire incident / Ambulance request):
 *   NEVER silently reuses a conflicting non-emergency draft or stale city; always resets
 *   cleanly to `initialType` and the current Home location.
 * - Normal "+ Report karein" (`initialType == null`):
 *   If there is no meaningful user draft, resets cleanly to the issue chooser + current Home location.
 *   If there IS a meaningful user draft, restores it explicitly with `restoredDraft: true` so the UI
 *   can show a clear banner and "Discard draft" button.
 */
export function resolveModalOpenState(params: {
  initialType: IssueType | null;
  existingDraft: ReportDraftSnapshot;
  inheritedLocation: InheritedLocationResult;
}): ModalOpenResolution {
  const { initialType, existingDraft, inheritedLocation } = params;
  const userDraft = hasMeaningfulUserDraft(existingDraft);

  // Explicit category entry (e.g. Fire incident or Ambulance request from Emergency modal)
  if (initialType) {
    if (userDraft && existingDraft.selectedType === initialType) {
      return {
        ...existingDraft,
        needsCityConfirmation: false,
        conflictNotice: '',
        candidateCities: [],
        restoredDraft: true,
      };
    }
    return {
      selectedType: initialType,
      title: '',
      description: '',
      photoData: '',
      place: '',
      landmarkSource: 'empty',
      city: inheritedLocation.city,
      area: inheritedLocation.area,
      lat: inheritedLocation.lat,
      lon: inheritedLocation.lon,
      needsCityConfirmation: inheritedLocation.needsCityConfirmation,
      conflictNotice: inheritedLocation.conflictNotice,
      candidateCities: inheritedLocation.candidateCities,
      restoredDraft: false,
    };
  }

  // Normal "+ Report karein" entry
  if (!userDraft) {
    return {
      selectedType: null,
      title: '',
      description: '',
      photoData: '',
      place: '',
      landmarkSource: 'empty',
      city: inheritedLocation.city,
      area: inheritedLocation.area,
      lat: inheritedLocation.lat,
      lon: inheritedLocation.lon,
      needsCityConfirmation: inheritedLocation.needsCityConfirmation,
      conflictNotice: inheritedLocation.conflictNotice,
      candidateCities: inheritedLocation.candidateCities,
      restoredDraft: false,
    };
  }

  return {
    ...existingDraft,
    needsCityConfirmation: false,
    conflictNotice: '',
    candidateCities: [],
    restoredDraft: true,
  };
}
