/**
 * Everything the legal pages (/mentions-legales, /cgu, /confidentialite) say about who publishes Lumo.
 * The values in brackets are NOT known yet: the team fills them in here, in this file only, before the public launch.
 * Never invent a name, an address, a SIRET or a legal status.
 */
export const LEGAL = {
  /** Who publishes the service: a person, an association or a company. */
  publisherName: '[à compléter : nom de l\'éditeur (personne, association ou société)]',
  publisherStatus: '[à compléter : statut juridique, et numéro SIREN ou RNA s\'il existe]',
  publisherAddress: '[à compléter : adresse postale de l\'éditeur]',
  publicationDirector: '[à compléter : nom de la personne directrice de la publication]',
  contactEmail: 'lumoapp68@gmail.com',
  /** Minimum age to open an account (CGU, « Ton compte »). A decision for the team: 15 is the French age of digital consent. */
  minimumAge: '[à compléter : âge minimum pour créer un compte, par exemple 15 ans]',

  /** Hosting: the app and its database run on Fly.io machines in Frankfurt (fly.toml: primary_region = "fra"). */
  hostName: 'Fly.io, Inc.',
  hostWebsite: 'https://fly.io',
  hostContact: 'compliance@fly.io',
  hostAddress: '[à compléter : adresse postale de Fly.io, Inc. (ses politiques publiques ne donnent qu\'une adresse de notification pour le droit d\'auteur)]',
  hostRegion: { fr: 'Francfort (Allemagne)', en: 'Frankfurt (Germany)' },

  updated: { fr: '18 décembre 2026', en: 'December 18, 2026', iso: '2026-12-18' },
} as const;

/** True while a placeholder is left: the pages show a visible notice so nobody mistakes them for final versions. */
export const LEGAL_INCOMPLETE = Object.values(LEGAL).some((v) => typeof v === 'string' && v.startsWith('[à compléter'));
