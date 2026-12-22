# Strata · 4D Repeatability Studio

[Open the studio](https://amham2018.github.io/seismic-4d-repeatability-studio/) or serve this repository with `python -m http.server 8091` and visit http://localhost:8091. Processing stays in the browser. The opening example is synthetic.

Import two co-registered numeric CSV matrices with identical dimensions. Rows run from earliest to latest time and columns are traces in matching order. Omit headers, coordinates and blank cells. Enter the shared sample interval and first time in milliseconds. For SEG-Y use two fixed-length, big-endian revision 0 or 1 sections (formats 1, 2, 3, 5, 8). Sampling comes from the binary header and time origin from trace delay. Rev 1 inline and crossline headers are checked in order when present. Verify registration independently. No coordinate transformation, resampling or trace weighting is applied. Maximum 48 MB and 2 million amplitudes per section.

Pick a trace on any section. Display gain and palette only affect rendering. The difference is shifted monitor minus baseline. Positive shifts delay the monitor. Manual shifts trim the gate to valid overlap. Auto-align searches integer shifts up to ±10 samples or a quarter of the gate, whichever is smaller. It maximizes signed normalized correlation on a common interior window. After shifting, use Full range with shift zero to restore the original extent.

## QC definitions

For gated samples B and shifted M, aggregate results pool all traces before calculating metrics. Sparklines show individual trace values in acquisition order.

- NRMS (%) = 200 RMS(M − B) / (RMS(B) + RMS(M))
- Correlation = dot(B,M) / (norm(B) norm(M)), without mean subtraction
- Predictability (%) = 100 × correlation² at the applied shift. Polarity reversal can score 100%, so check signed correlation too.
- RMS ratio = RMS(M) / RMS(B)

Undefined metrics appear as dashes and blank CSV fields. Export QC writes pooled and per-trace results, gate and shift. Compare surveys over matching gates. Global alignment cannot distinguish acquisition timing from physical time changes. Validate results before interpretation.

## Review and export

Trace QC screens for undefined correlation, negative correlation and NRMS above a configurable threshold. The initial 40% is an example only. Click a trace number to inspect the waveforms. Report compares shifted and unshifted metrics over the same gate. Save JSON for settings, notes and trace results, CSV for tabular analysis or print the summary. Export before changing projects or reloading. Use Projects to explicitly save a copy to local browser storage.

## Checks

Run `node reader.test.js`. With the HTTP server running, Python Playwright installed and Chromium at /usr/bin/chromium, run `python smoke.py`. Fixtures are synthetic. Verify against reference field data before operational use.

## Version 3 workspace

Survey map builds an ordinal grid for unique, complete revision 1 inline and crossline pairs. Both axes must have multiple values. Labels are sorted, and bins have equal display width regardless of physical spacing. This is not a georeferenced map. Other inputs use a trace strip. The original 2 million sample-value, 16,000 trace, 16,000 sample and 48 MB limits per survey apply.

Pick a bin or section and choose Inspect line. Switch inline/crossline in Sections. The cards, global shift and QC tables cover the entire pair. Attribute maps use the gate. Slice maps show one time, with missing overlap left blank. Data range adjusts contrast per map. Fixed scale permits comparisons across gates and times within a survey. Section colors clip at 75% of baseline peak at unity gain.

Spectra uses the selected gated trace. Values are demeaned, Hann weighted and zero-padded to the next power of two. Export contains one-sided linear amplitudes corrected for coherent gain. Relative dB uses a shared maximum and an −80 dB display floor. Zero padding does not increase physical resolution.

Projects stores survey arrays, notes, gate, shift, threshold and navigation locally in IndexedDB. Only save data suitable for this browser profile and origin. Other pages on the same origin may access it. Clearing browser data can remove projects. Keep original survey files separately.
