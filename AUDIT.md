# Strata 7.0 | 4D workstation audit

## Release decision

Use this build for local, paired post-stack time-domain analysis, controlled synthetic exercises and independent QC of selected seismic blocks. Field acceptance is pending. No client seismic volumes, acquisition reports, coordinate reference definitions, processing histories or independently interpreted reference surfaces were supplied.

The audit covers the path from paired import to attribute and seismic export. It does not certify a processing sequence, field repeatability target or reservoir interpretation.

## Linked interpretation · 7.0

The comparison views read the same baseline, bulk-shifted monitor and optional FIR as the active window. Unsupported monitor samples and excluded traces are blank. The difference display has an independent gain multiplier. A fixed TWT slice samples the nearest recorded sample at the selected time independent of the gate. Interval metrics remain gated. The shared-scale survey preview uses raw amplitudes, while single survey previews use their own RMS scales.

Connected components use four-neighbour adjacency in the ordered bin grid, with equal sign and inclusive magnitude threshold. Zero and nonfinite values are excluded. Only the first 200 regions are listed, while the CSV contains all qualifying bins. Counts describe ordinal bins, not physical area or pore volume. No fault or spatial-gap barriers are inferred. On an unindexed section the grouping uses adjacent trace records. Verify navigation before using these results.

Run `node --test *.test.js` and serve the project locally on port 8091. Run `station_smoke.py`, `smoke.py`, `picker_smoke.py`, `delivery_smoke.py` and `survey_smoke.py` with Python, Playwright and Chromium. The new checks compare a TWT slice to sample subtraction, visit a region peak, export CSV and PNG, round-trip the saved layout and verify linked positions in all three raw preview panes. Project data is local to the current browser. Archive exported deliverables independently.

## Survey screening · 6.1

The survey worker reads fixed-length, big-endian SEG-Y revision 0 or 1 in batches of up to 8 MB per vintage. It reads complete records even for a narrow gate. Attribute arrays, bin indices and exports still scale with trace count. The scan enforces identical file revision, dimensions, time origin, interval and indexed bin order, and rejects conflicting CDP positions or units where available. Independently confirm the geometry, datum, processing history, polarity and amplitude scaling. The map uses ordinal bin spacing. Verify positional pairing manually when header indices are absent.

The scan uses a common sample interval across traces. Use horizon-relative windows after opening a block. Pooled NRMS uses summed energies across live pairs. The selected-area mean weights each valid trace equally. Delay QC suppresses unreliable delays while retaining other valid attributes. An anomaly alone cannot distinguish reservoir change from acquisition or processing differences.

Reproduce the survey checks with `node --test survey-scan.test.js` and `python survey_smoke.py` against the local server on port 8091 with Chromium and Playwright. The simulated 17,000-record long-trace case checks maximum read size beyond the editor's 128 MB record limit. A separately encoded 120 × 200 SEG-Y pair tests 200 dead traces, a localized 4 ms delay, the 224-sample gate, both scan exports and nonconsecutive record identity after opening and exporting 496 traces. These fixtures do not establish throughput or field accuracy at the one-million-trace ceiling.

## Findings and changes since 5.8

| Area | Finding | Change and remaining checks |
| --- | --- | --- |
| Input size | A whole-file read kept larger surveys out of the reader. | Read fixed-length SEG-Y trace blocks from disk. Trace and sample limits apply to the selected analysis block. Check block boundaries and survey extents. |
| Pair identity | Matching trace count and order did not establish physical bin alignment. Repeated IDs could fall back to positional pairing. | Reject duplicate indexed bins. Require identical unique bin sets for optional monitor reordering. Keep the monitor permutation. Positional CSV and unindexed SEG-Y still require independent order verification. |
| Coordinates | Equal bin numbers could mask different locations. | Compare scaled revision 1 CDP X/Y and coordinate unit codes. Block discrepant coordinates unless the user records an override. Record both positions for conflicting bins. Missing coordinates remain a warning. CRS, datum and navigation are external checks. |
| Trace quality | Dead traces could affect pooled residuals, shift estimation and operator fits. | Exclude either-vintage dead or dummy IDs and all-zero selected traces from alignment, pooled statistics, window ranges, matching and 4D maps. Retain trace order and reasons. Inspect original sections separately. |
| Interpretation | A window statistic can obscure opposite polarity changes within a sand. | Extract a signed sample at the same fractional window position on each trace for baseline, shifted monitor or difference. Verify the orange section path. Nearest-sample rounding is used. |
| Matching | A reduction in training NRMS can be misleading. | Show training and validation support, finite-pair improvement counts, median NRMS change, accepted delay count and delay percentiles by interval. Require independent geological review of validation windows. |
| Output | Attribute tables did not provide a portable seismic difference product. | Write common-support difference or monitor traces in SEG-Y or numeric CSV. Package the seismic with its settings, trace attributes and horizon snapshots. Test the receiving system’s header mapping before delivery. |

## Recommended operating sequence

1. Confirm baseline and monitor acquisition dates, processing versions, sample polarity, phase, wavelet, datum, CRS and equivalent stacking or angle range. Use time-migrated, co-registered post-stack data.
2. Choose **Import pair**. Check sampling, trace block and sample range. The same 1-based inclusive selection is applied to both files before bin matching. Enable reordering only for equivalent bins. Verify positions and dead traces in **Deliverables** and **Trace QC**.
3. Inspect linked sections. Use **Alignment** on a geologically stable time gate. Positive applied shift delays the monitor. Review the peak and search limits. A shift change invalidates the FIR.
4. In **Set windows**, isolate a training interval, a separate stable validation interval and the reservoir. Check the picked boundaries, coverage and filter margins. Avoid fitting on the target. Shared filter samples weaken the independence of a validation interval.
5. Compare before-FIR and matched stages. Inspect NRMS, zero-lag similarity, RMS change, difference, signed slices and residual delays. Positive residual delay means later monitor arrivals. A differential delay subtracts the reference-window residual. Inspect rejected and ambiguous correlations before interpreting a map.
6. Open **Deliverables**. Review input warnings, output time range and current stage. Download a package. Independently reopen the seismic and compare representative bins against the displayed section. Save the local project separately if edits must be resumed.

## Output contract

The ZIP contains one selected seismic product, active-attributes.csv, all-intervals.csv, run.json and horizons.json. The product uses baseline trace order and all samples with complete shifted monitor and filter support. The display ROI and color clipping never crop the seismic. The sign of the difference is monitor minus baseline. No local delay estimates are applied as warps.

SEG-Y output uses revision 1, fixed-length big-endian IEEE Float32 traces and a new ASCII textual header. The writer sets interval, delay, sample count, sequence numbers, trace identification and known IL/XL. Supplied baseline CDP identification, coordinate scalar, coordinate units and CDP X/Y fields are retained where available. Original acquisition statics, mutes, auxiliary headers and CRS descriptions are not reconstructed. Excluded traces are zero-filled and carry trace ID 2. Numeric matrix CSV also zero-fills exclusions. Use the accompanying QC columns and run record to distinguish missing bins from true zero difference.

## Validation and residual risk

- Automated numerical coverage includes all 134 synthetic pairs, modeled delay recovery, picker edits, tracking, shift, FIR, wavelet, window and reader checks.
- The independent Python fixture uses 20 reordered traces on a 4 × 5 grid, 192 samples at 2 ms, a deliberate 0.25 amplitude difference, a dead monitor trace and an injected coordinate conflict. The browser selects samples 6–183. The independent decoder checks all 178 exported samples per trace, delay 1210 ms, IEEE values, bin headers, positions and trace IDs. ZIP integrity, table dimensions, source trace mapping and JSON metadata are checked separately.
- Run `node --test *.test.js` from the repository root. Serve with `python -m http.server 8091`. Run `python smoke.py`, `python picker_smoke.py` and `python delivery_smoke.py` with Playwright and Chromium installed.
- The active analysis block is limited to 2 million amplitudes, 16,000 traces and 16,000 samples per survey. SEG-Y reads at most 128 MB of full trace records per selection. CSV input is limited to 48 MB per file. Fixed-length big-endian revision 0/1 formats 1, 2, 3, 5 and 8 are supported. Variable trace lengths, non-unit time scalars, prestack gathers, depth conversion and automatic spatial registration are outside the supported workflow.
- All processing and project storage occur in the browser. ZIP files contain survey names, coordinates, notes and interpreted surfaces. Handle them under the same data controls as the inputs. Browser storage is not an archival backup.
