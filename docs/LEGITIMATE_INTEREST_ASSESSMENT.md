# Legitimate interest assessment: negotiation records

Controller's record under LGPD art. 10 §3. Controller: ALEXANDRE AULER KRABBE LTDA
(CNPJ 35.340.897/0001-87). Date of this assessment and next review: 2026-10-19. Review
it again when what a negotiation stores changes, or at the latest in a year.

## Purpose

When a seller shares or downloads a PDF report, Sator records that a report was sent:
which cultivar, how much volume, in which city and state, by which code, partner and
brand, and the client and farm names the seller typed. The legitimate interest (art. 7,
IX) is commercial follow-up: partners and brands, and Sator's owner, see how the tool is
used in the field, which cultivars are offered where, and which sellers are active. A
record shows that a report left the app, not that a sale happened.

## Necessity

Collected: client name and farm name (both optional, as typed), the calculation's
inputs and results, volume and value, share or download, the seller's code with the
partner and brand names at that date, approximate city, state and country, and the
delivery and receipt timestamps. The client name is what lets the owner see repeat
negotiations with the same client; it is the only data that identifies a person.

Not collected: any IP address (the location is derived from the IP when the record
arrives and only the city, state and country are kept), a client's phone, e-mail,
document number or address, or the report file itself. Totals and breakdowns work without
names, so names are visible to superusers only. Without the record the owner has no view of
field use at all, and no less intrusive data answers "who is this being sent to"; where
the client's identity is not needed, it is not shown.

## Balancing

A client who receives a report from a seller expects the seller to keep their name
for the deal. Sator keeping a copy, visible to the owner, is less expected, so the PDF
tells the client: when a client or farm name is present, its footer carries "Nome e
fazenda registrados no Sator" with the privacy contact, and the policy (sections 3.2, 5,
7, 9) describes the record. The data is low in sensitivity: a business contact's name and
a farm, tied to a seed quote. It is not a special category under art. 5, II. There is no
profiling of the client, no automated decision, no advertising, no sale and no transfer to
third parties for their own purposes. The effect on the client is limited to the owner
being able to read that a report was sent to them. The seller's side is covered by the
same record: the code and location are the seller's, shown to staff who already manage
those codes. The balance favours the processing, given the safeguards below.

## Safeguards

- Client and farm names are readable only by superusers, a status the API re-reads from
  the database on every request, so removing it takes effect at once.
- Any client can ask, through the policy's contact channel, for their name and farm
  to be anonymised in every negotiation; the console can anonymise one record or all of a
  client's. The rest of the record, which identifies no one, is kept.
- Retention is 5 years from receipt, then the row is deleted by a database trigger.
  Records waiting on a seller's device are dropped after 30 days.
- No IP is stored; location is city-level only.
- The CSV export is superuser-only and guards against spreadsheet formula injection.
- Processing follows the policy's section 6: hosting and storage providers are listed
  there, including the international transfer basis (art. 33, II).
- Data subjects may ask for this assessment through the channel in section 16 of the
  policy.
