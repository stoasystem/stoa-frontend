/*
 * The prerequisites between mathematics and physics, as the real knowledge
 * base has them (#868): `from` a mathematics star, `to` the physics star that
 * needs it. Copied from stoasystem/stoa-backend,
 * src/stoa/services/knowledge_base_cross_subject.json (stoa-backend#759), its
 * reasons left out. The knowledge map sends them among its `prerequisites`,
 * in the same shape as every other. To refresh, copy again. Dev only.
 */
import type { Prerequisite } from '@/features/starmap/model/starMap'

export const KNOWLEDGE_BASE_CROSS_SUBJECT: readonly Prerequisite[] = [
  { from: 'prozentrechnung-verhaeltnisse-und-proportionalitaet', to: 'physik-mechanik-masse-dichte-und-gewichtskraft' },
  { from: 'geometrie-volumen-und-oberflaeche-von-koerpern', to: 'physik-mechanik-druck-und-auftrieb' },
  { from: 'gleichungen-lineare-funktionen', to: 'physik-mechanik-bewegung-geschwindigkeit-und-beschleunigung' },
  { from: 'geometrie-parallelogramme-und-besondere-vierecke', to: 'physik-mechanik-kraefte-zusammensetzen-und-gleichgewicht' },
  { from: 'gleichungen-quadratische-funktionen', to: 'physik-mechanik-freier-fall-und-wurfbewegungen' },
  { from: 'geometrie-trigonometrie', to: 'physik-mechanik-freier-fall-und-wurfbewegungen' },
  { from: 'geometrie-kreis-umfang-flaeche-und-sektor', to: 'physik-mechanik-kreisbewegung-und-gravitation' },
  { from: 'gleichungen-bogenmass-und-einheitskreis', to: 'physik-mechanik-kreisbewegung-und-gravitation' },
  { from: 'zahlen-potenzen-und-potenzgesetze', to: 'physik-mechanik-kreisbewegung-und-gravitation' },
  { from: 'zahlen-rechnen-mit-quadratwurzeln', to: 'physik-mechanik-mechanische-energie-und-energieerhaltung' },
  { from: 'gleichungen-lineare-gleichungssysteme', to: 'physik-mechanik-impuls-und-stoesse' },
  { from: 'gleichungen-trigonometrische-funktionen', to: 'physik-mechanik-mechanische-schwingungen' },
  { from: 'gleichungen-trigonometrische-funktionen', to: 'physik-mechanik-mechanische-wellen' },
  { from: 'gleichungen-trigonometrische-formeln', to: 'physik-mechanik-mechanische-wellen' },
  { from: 'geometrie-winkel-messen-und-berechnen', to: 'physik-optik-akustik-ausbreitung-reflexion-und-brechung-des-lichts' },
  { from: 'geometrie-aehnlichkeit-und-zentrische-streckung', to: 'physik-optik-akustik-linsen-und-optische-geraete' },
  { from: 'gleichungen-bruchterme-und-bruchgleichungen', to: 'physik-optik-akustik-linsen-und-optische-geraete' },
  { from: 'geometrie-trigonometrie', to: 'physik-optik-akustik-wellenoptik' },
  { from: 'prozentrechnung-verhaeltnisse-und-proportionalitaet', to: 'physik-elektrizitaet-widerstand-und-ohmsches-gesetz' },
  { from: 'gleichungen-lineare-gleichungssysteme', to: 'physik-elektrizitaet-schaltungen-und-innenwiderstand-berechnen' },
  { from: 'zahlen-potenzen-und-potenzgesetze', to: 'physik-elektrizitaet-coulombsches-gesetz-und-elektrisches-feld' },
  { from: 'gleichungen-exponential-und-logarithmusfunktionen', to: 'physik-elektrizitaet-potential-spannung-und-kondensator' },
  { from: 'gleichungen-ableitung-und-ableitungsregeln', to: 'physik-elektrizitaet-elektromagnetische-induktion' },
  { from: 'gleichungen-trigonometrische-funktionen', to: 'physik-elektrizitaet-wechselstrom-transformator-und-selbstinduktion' },
  { from: 'gleichungen-umgekehrt-proportionale-funktionen', to: 'physik-waerme-ideales-gas-und-kinetische-gastheorie' },
  { from: 'prozentrechnung-prozente-und-prozentrechnung', to: 'physik-waerme-thermodynamik-und-waermekraftmaschinen' },
  { from: 'gleichungen-exponential-und-logarithmusfunktionen', to: 'physik-modern-kernphysik-und-energieversorgung' },
  { from: 'daten-mittelwert-median-und-modalwert', to: 'physik-praxis-messen-energiesparen-steuern' },
]
