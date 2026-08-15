# Feature Update: Limit Comparison to Two Calculations

## Goal

Update the comparison screen to allow **only two calculations** at a time.

The current implementation allows unlimited calculations. This should be changed to improve usability and make the comparison clearer.

---

# Comparison Rules

- Allow a maximum of **2 calculations**.
- If the user tries to add a third calculation:
  - Show the message:

> "Only two calculations can be compared at the same time. Please remove one before adding another."

- Alternatively, disable the "Compare" action until one comparison is removed.

The comparison should always be between:

- Product A
- Product B

---

# Comparison Screen

Display the following information side by side.

### Basic Information

- Cultivar
- Treatment
- PMS (Thousand Seed Weight)
- Purity
- Germination
- VC (Cultural Value)
- Kg/ha
- Price per Kg
- Total Cost per Hectare
- Pure Viable Seeds per m² (PVS/m²)
- Established Plants per m²

---

# Automatic Calculations

## 1. Pure Viable Seeds Advantage

Formula

```
((PVS_A - PVS_B) / PVS_B) × 100
```

Example

- Product A = 40
- Product B = 25

Result

> Product A delivers **60% more Pure Viable Seeds per m²**.

Highlight the best result in green.

---

## 2. Established Plants Advantage

Formula

```
((Plants_A - Plants_B) / Plants_B) × 100
```

Example

- 20 plants/m²
- 12 plants/m²

Result

> Product A establishes **66.7% more plants per m²**.

Highlight the best result.

---

## 3. Plants per Hectare

Formula

```
Plants per hectare = Plants/m² × 10,000
```

Example

- Product A = 200,000 plants/ha
- Product B = 120,000 plants/ha

Also calculate

```
Difference in established plants per hectare
```

Example

> Product A establishes **80,000 more plants per hectare**.

---

## 4. Cost per Established Plant

Formula

```
Cost per hectare / Plants per hectare
```

Display:

- Cost per plant
- Cost per 1,000 established plants

Highlight the lowest cost.

---

## 5. Investment Efficiency Index

Formula

```
Plants per hectare / Total Cost per hectare
```

Unit

```
Established plants per invested currency unit
```

Higher values are better.

---

# Comparison Dashboard

Create a comparison table.

| Indicator | Product A | Product B | Best |
|-----------|-----------|-----------|------|
| Cost/ha | | | |
| PVS/m² | | | |
| Plants/m² | | | |
| Plants/ha | | | |
| Cost per 1,000 Plants | | | |
| Efficiency Index | | | |
| PVS Advantage | | | |
| Plant Advantage | | | |

Automatically highlight the best value in each row.

---

# Automatic Technical Report

Generate a report after every comparison.

Template:

## Comparison Report

Product A showed superior agronomic performance.

- Delivers **XX% more Pure Viable Seeds per m²**.
- Establishes **XX% more plants per m²**.
- Produces **XX more established plants per hectare**.
- Provides better investment efficiency by generating more established plants per invested currency unit.

Although the initial investment per hectare may be higher, the greater plant population improves pasture establishment, soil coverage, stand uniformity and production potential.

## Conclusion

The comparison should emphasize **value delivered instead of purchase price**.

The recommendation must be based on:

- Pure Viable Seeds
- Established Plants
- Cost per Established Plant
- Investment Efficiency

rather than simply comparing cost per hectare.

---

# UI Requirements

- Maximum of **2 comparison cards**.
- Keep the existing "Clear Comparison" button.
- Automatically update all calculations whenever one of the two products changes.
- Use green highlights/icons to indicate the better result.
- Keep the interface clean, simple and mobile-friendly.
- The comparison should be understandable by farmers and sales representatives with no technical background.

# Translations

Don't forget about the language translation for all that
