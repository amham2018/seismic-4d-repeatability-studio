# Strata · 4D Repeatability Studio

[Open the studio](https://amham2018.github.io/seismic-4d-repeatability-studio/) or serve this repository with `python -m http.server 8091` and visit http://localhost:8091. Processing stays in the browser. The opening example is synthetic.

## Linked interpretation workstation · v7.0.0

[Open the braided-channel example](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=gas-braid&v=7.0.0). Open **4D analysis** and select an interval, processing stage and map attribute. The four-view layout links three selectable seismic panels to the map. The project explorer lists available analysis intervals, horizon visibility and bookmarks.

- Use the section menus or drag a survey object from the explorer. Choose curtain, blend or flicker to compare registered vintages. The sliders set curtain location or monitor weight. Gain and difference amplification affect the display only.
- Change direction with Inline / Crossline. Page Up and Page Down step through lines. Left and right arrows step through traces outside form fields. Click a section to set the active trace and time. Wheel zooms vertically, drag pans vertically and double-click fits the full section. Drag the divider to resize columns.
- **Fit interval** includes both gate edges across the current line. Cyan dashes show analysis boundaries. Horizon colours follow the picker. Orange follows the active slice. A fixed time slice uses the selected TWT across all valid traces, while an interval slice follows local gate bounds.
- **Trace diagnostics** restores waveform, correlation and distribution tools. Drag a rectangle on the map to restrict descriptive statistics and anomaly screening. Use **Clear ROI** in Distribution to reset.
- **Anomalies** starts at the 90th percentile of absolute finite map values in scope. Adjust threshold, minimum size and sign. Inspect a peak or export the full bin list. **PNG** captures the seismic comparison. Use **Projects** to save the layout and bookmarks on this device.
- **Survey scan** previews three aligned sections with a common display scale of three baseline RMS amplitudes and caches the three most recent sections in this session. Scan products remain raw, without shift or FIR.

The web edition uses the existing local project store. Detailed editing remains block-based. Native desktop streaming, GPU volume rendering and multi-monitor-vintage processing remain future milestones.

## Survey scan · v6.1.0

Open **4D analysis → Survey scan** on a synthetic demo, or choose two local amplitude SEG-Y files in **Import pair → Scan all traces**. Set a common one-based inclusive sample gate. The scan reads all traces in bounded batches, ignoring the import trace range. It uses the raw monitor without a shift or matching filter.

- Map NRMS, difference RMS, RMS change, zero-lag similarity, peak correlation or accepted delay. Positive delay means the monitor arrives later. Check the CDP comparison count, excluded pairs and delay acceptance before interpreting a map.
- Click a bin to inspect an inline or crossline. Switch between baseline, monitor and difference. Dense maps show the largest absolute value in each tile. Zoom in to resolve individual bins.
- Drag a rectangle or select a line. **Survey CSV** includes every trace. **QC JSON** records sources, parameters, registration checks, rejection counts and a summary of the selected area.
- Save the current project before choosing **Open in 4D analysis**. This rereads the selected records for horizon interpretation, matching and deliverables. Reopen **Survey scan** to investigate another area. **Release scan** clears the overview.

Scans require matching trace order and sampling. Indexed data need a complete rectangular IL/XL grid. Unindexed data use trace order. The maximum is one million traces per file, with a gate of 2–16,000 samples. Browser resources and disk speed determine practical limits. Detailed editing still requires at most two million samples per vintage. See [audit and field checks](AUDIT.md).

## 4D deliverables · v6.0.0

[Read the audit and operating procedure](AUDIT.md). Start with **Import pair** for field data. **Deliverables** reviews registration, window coverage, validation and the selected processing stage. Use the **Slice** attributes to compare the same normalized position within an interval. **Download package** exports the chosen seismic product, both attribute tables, run record and interpreted horizons together.

## Horizon interpretation · v5.8.0

Choose **Pick horizon** to open a baseline section. The Horizons panel manages independent surfaces. Create or duplicate a horizon, change its name or color, toggle visibility, or lock it. Import a CSV or use **From surface** to copy H1, H2 or the seabed onto the nearest survey samples. Keep the original surfaces for sub-sample work. Only adjacent picks are joined. Toggle **Show nodes** to inspect individual picks. Orange nodes indicate interpolated bins.

| Tool | Interaction |
| --- | --- |
| Point (P) | Click to place or reposition a pick on one trace. |
| Draw (D) | Drag across a section. Intermediate traces follow the stroke and the selected snap. |
| Guided (G) | Click a baseline seed, move to preview a correlated path, then click to commit. A failed step blocks the segment. Shift-click starts a separate seed. Right-click ends the path. |
| Erase (E) | Drag across traces to remove active picks in that range, regardless of pointer time. |
| Track line | Extend seeds along the current section in both directions. Existing picks are preserved. Use Auto track for a volume or a preview with a guide surface. |

Free, peak, trough and signed zero crossing snaps use the displayed panel. Zero crossings use the first sample after the sign change. XCOR snapping, Guided and Track line always use the baseline. Guided uses the nearest peak or trough for Free, and follows its polarity. Search and minimum correlation are adjustable. The local correlation window contains 15 samples and the step is limited by the search radius. Check before accepting results near faults and repeated wavelets.

**Esc** stops editing. **Ctrl+Z** and **Ctrl+Y** undo and redo per horizon, including a full stroke or tracking pass. History holds the last 100 edits during the session. Projects retain all horizons, active selection, styling, locks and pick metadata. Older single-horizon projects open as Horizon 1. In **Set windows**, copy named horizons independently into H1, H2 or the seabed. These are snapshots. Copy again after editing to update a window.

## Horizon tracking · v5.7.0

Open **Auto track** on the ribbon or in Sections. The tracker works on baseline amplitudes in a browser worker. Full 3D tracking uses sorted inline and crossline neighbors on complete rectangular surveys. Other data use acquisition order in a single section. Distances are in bins. Verify line spacing and registration first.

1. **Seabed · first event** — Set From and To around the expected water bottom. Choose polarity and a detection threshold relative to each trace’s largest absolute amplitude in that gate. The earliest qualifying extremum needs at least one neighboring match within the step and correlation limits. Inspect the result for coherent noise, multiples and false first arrivals. The demos contain idealized reflectors with no independently labeled seabed.
2. **Seeded XCOR** — Place baseline seeds with **Pick horizon** in Sections or click events in the preview section. Preview seeds remain temporary until accepted. Start on the same event on both sides of major faults. The interactive XCOR guide snaps the first seed to a local extremum and searches the configured radius around subsequent clicks against the closest pick on the line (15 samples, default minimum correlation 0.75). For automatic tracking, choose a peak, trough or either polarity. Seeds stay fixed. Select a loaded seabed, H1 or H2 to predict local dip. The maximum step then applies to the residual displacement. Missing guide picks stop propagation.
3. **Interpolate picks** — Set Max gap in bins. Opposing picks along rows, columns and diagonals support inverse-squared-span weighted interpolation. Optional local triangles fill enclosed bins from scattered picks on a 3D grid. The step limit screens excessive slopes. Fills are rounded to samples, cannot seed additional fills in the same pass, and are not measured events. Set gap to zero in the other modes to leave holes open.

The tracker uses a centered, zero-mean normalized cross-correlation over twice the selected half-width plus one sample. Optional three-sample smoothing uses weights ¼, ½, ¼ before detection and correlation. Seeded propagation requires the chosen polarity and at least 20% of the source amplitude magnitude. It prioritizes strong local matches with small residual steps. Local correlation does not establish geological continuity. Repeated events can cause cycle skips and interpolation can bridge faults. Check multiple sections before use.

**Preview** shows pick time, coverage or local XCOR. Click the map to inspect a section. Yellow points are seeds, cyan points are seismic picks and orange points are fills. **QC CSV** records the source and correlation. **Accept picks** updates Sections and supports Undo. Seabed detection replaces picks in scope. **Accept & set windows** stages the detected seabed and a seabed-relative W1 for review. For other methods, use **Use section picks** beside H1, H2 or Seabed. Apply the windows to retain a separate copy. Clear picks before seeding a different reflector. Save in Projects to retain your work.

## Horizon windows · v5.6.0

Open **Set windows**. Synthetic pairs start with two baseline horizons. Reservoir models use the actual top and base of the sand, including local thickness changes. North Sea models use baseline reflector 18 and reflector 21. Each trace uses the same time boundaries for both vintages after the selected monitor shift, so the windows preserve the measured time change.

- **H1 + ms** or **H2 + ms** follows one horizon. Enter −40 and 60 for a window from 40 ms above to 60 ms below that pick.
- **H1 → H2** follows both surfaces. Enter 0 and 0 to measure the interval itself, or −20 and 30 to include 20 ms above the top and 30 ms below the base.
- For imported surveys, load each surface from a CSV or copy current picks from Sections using **Use section picks**. Each copy is independent. Repick the second horizon and copy it into H2. Apply the windows and save in Projects to keep both. Until you supply picks, imported surveys open with absolute times.

The editor reports trace coverage before matching. Missing picks, crossed boundaries, intervals shorter than two included samples and incomplete coverage are excluded. No gap filling is performed. **4D analysis** shows the sampled boundaries on the seismic section. Maps, wavelets and matching use the same per-trace limits. **All maps CSV** includes both pick times and the actual first and last sample times. Previously saved windows retain their references.

## Variable geology · v5.5.0

Open **Synthetic modeling → Geology** to change the structure while retaining the current footprint and monitor properties. The 120 reservoir examples use 20 geological parameter sets across ten templates. Each group of six processes shares its geological setting. The 12 QC exercises also use variable bedding. **Original structure** keeps the two original examples and older JSON models reproducible.

Compare [folded beds](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=gas-braid), [a graben](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=gas-wells) and [a dome](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=gas-ring). Search the library by geological name. The section preview shows the baseline at the target center inline without acquisition noise.

Relief and bed spacing use two-way milliseconds. Rotation acts in normalized survey coordinates. The geology seed changes layer amplitudes, small-scale bedding and structural position independently of noise. Sand thickness is the nominal maximum. Variation reduces it locally before the monitor thinning and velocity changes are applied. The guided analysis displays local baseline thickness and predicted travel-time change at the selected trace. These time-domain templates approximate geological shapes without depth conversion, ray tracing or depositional simulation.

## Demo library

[Browse 134 editable synthetic surveys](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=library) or choose **Project → Demo library**. Search by shape or effect, then preview the prescribed change, copy a direct link, load a pair or choose **Edit model**. Save current work in Projects before switching surveys.

The library includes the original North Sea and gas plume models, 12 North Sea repeatability exercises and 120 reservoir cases. Compare the same 20 footprints under gas injection, water replacement, thermal softening, compaction, density change alone and polarity reversal. Try [braided channels](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=gas-braid) or [annular compaction](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=compact-ring). Positive Δt means a later monitor arrival. Full-strength Δt describes the maximum prescribed change at unit weight. Local shifts vary across the footprint. Compare the deeper W3 window with W1 to check the shift.

These are illustrative acoustic models with prescribed velocity, density and thickness changes. The labels describe idealized scenarios. No field observations or dynamic fluid-flow calculations are involved.

## Survey input

Import two co-registered numeric CSV matrices with identical dimensions. Rows run from earliest to latest time and columns are traces in matching order. Omit headers, coordinates and blank cells. Enter the shared sample interval and first time in milliseconds. For SEG-Y use two fixed-length, big-endian revision 0 or 1 sections (formats 1, 2, 3, 5, 8). Sampling comes from the binary header and time origin from trace delay. Rev 1 inline and crossline headers are checked in order when present. Verify registration independently. No coordinate transformation, resampling or trace weighting is applied. Select up to 2 million amplitudes per survey. CSV files are limited to 48 MB. The selected SEG-Y trace records may occupy up to 128 MB.

Pick a trace on any section. Display gain and palette only affect rendering. The difference is shifted monitor minus baseline. Positive shifts delay the monitor. The gate controls retain the requested range. Only overlapping samples enter the comparison. Auto-align maximizes signed normalized correlation over a common interior using integer shifts up to the selected limit (1–50 samples, default 10) or a quarter of the gate, whichever is smaller. A missing, tied, nonpositive or boundary peak leaves the shift unchanged. Check the reported search range, sampled peak and overlap before interpreting the result. A shift change invalidates any previously fitted filter. Refit on a stable calibration interval.

## 5.3.0 · Synthetic modeling

[Open the gas plume example](https://amham2018.github.io/seismic-4d-repeatability-studio/?demo=gas). Use North Sea or Gas plume on the ribbon to load a preset. Synthetic modeling edits the current recipe. The footprint shows prescribed relative strength, not an inverted property. Save JSON stores the editor values and Load JSON restores them. Generate pair replaces the current session. Use Projects to preserve existing work. Baseline CSV and Monitor CSV generate raw sample-major matrices from the editor values, excluding any later bulk shift or filter. Both use 2 ms sampling. Columns advance crossline first. Headerless CSV reimport uses trace order and cannot recover the grid, so keep the recipe or a local project as well.

**North Sea** uses 80 crosslines × 48 inlines, 360 samples from 1200 ms. Ricker pulses follow curved reflectors with a fault offset. The elliptical depth-localized anomaly attenuates and delays the monitor. Noise is deterministic. The original default arrays are retained. Use zero noise, regional delay and variation to isolate the target.

**Gas plume** uses 96 crosslines × 56 inlines, 352 samples from 1400 ms. The sand sits between shales of impedance 7200 in units of m/s times g/cm³. The baseline has Vp 3000 m/s and density 2.25 g/cm³. At full strength the monitor loses 16% of Vp and 5% of density. A laterally varying footprint tapers toward a sealing fault. Normal-incidence top reflectivity is (Zsand − Zshale)/(Zsand + Zshale), with opposite sign at the base. The 84 m layer has two-way times of 56 and 66.67 ms, so deeper arrivals shift by 10.67 ms at maximum change. A 32 Hz Ricker pulse and independent seeded noise complete the pair. The deeper arrivals are delayed by the full modeled change, with no acquisition static. This illustrative acoustic model omits multiples, transmission losses, attenuation and fluid-flow simulation. It does not predict saturation.

- W1 (220 to 80 ms above H1) measures residual noise in the stable overburden.
- W2 (38 ms above H1 to 44 ms below H2) maps RMS of monitor minus baseline across the reservoir. A large amplitude change can weaken correlation here.
- W3 (138 to 250 ms below H2) maps differential delay relative to W1 below the sand. Compare the center trace at IL 3128 / XL 4148 with the flanks.

Choose zero Vp loss, density loss and noise for an identical-survey control. Noise percentages scale each preset’s own uniform noise amplitude. Delay and reflectivity readouts in the editor refer to full prescribed strength. The guided window buttons are available while the preset window definitions remain unchanged.

## 5.2.0 · Workspace themes

Open **Themes** in the title bar to switch instantly. Marine Blue is the default for new browsers. Graphite and Deep Teal are dark single-hue alternatives. Silver provides a light neutral workspace. Workstation and Dark remain available and previously saved preferences are respected. The choice is local to this browser. Plot colors for scientific data, survey values and saved analyses are unchanged.

## 5.1.0 · Workstation update

The title bar switches between Workstation and Dark. The preference stays in this browser. Existing IndexedDB projects remain in the same database. The original global gate may already have been trimmed in older saves. The requested and effective gates are recorded separately in new JSON reports.

The 4D attribute selector adds two amplitude diagnostics for the active stage. RMS ratio in dB equals 20 log10(RMS(M) / RMS(B)) and requires energy in both signals. Signed gain equals Σ(B M) / Σ(M²), the zero-intercept least-squares coefficient for scaling M to B. It requires nonzero monitor energy. Neither diagnostic changes the monitor. The corresponding CSV columns follow the existing fields.

Window validation reports the count of traces with lower NRMS and the median change in percentage points among finite before/after pairs. Check these alongside the pooled values to identify cases where a few high-energy traces dominate. The calculation window is training data. Use disjoint filter support and independent field checks for validation.

The ribbon exports the active map, wavelet or spectral data where applicable. Sections, Trace QC and Report export global QC. Versioned reports, assets and the SEG-Y worker now use the same release. SEG-Y trace intervals are checked in integer microseconds to avoid false mismatches after conversion to milliseconds.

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

Run `node --test *.test.js`. With the HTTP server running, Python Playwright installed and Chromium at /usr/bin/chromium, run `python smoke.py`. Fixtures are synthetic. Verify against reference field data before operational use.

## Version 3 workspace

Window maps use an ordinal grid for unique, complete revision 1 inline and crossline pairs. Both axes must have multiple values. Labels are sorted, and bins have equal display width regardless of physical spacing. This is not a georeferenced map. Other inputs use a trace strip. Each selected survey block can contain at most 2 million sample values, 16,000 traces and 16,000 samples per trace.

Pick a bin and choose Inspect section. Switch inline or crossline in Sections. The cards and QC tables use the section gate across the whole survey.

Spectra uses the selected gated trace. Values are demeaned, Hann weighted and zero-padded to the next power of two. Export contains one-sided linear amplitudes corrected for coherent gain. Relative dB uses a shared maximum and an −80 dB display floor. Zero padding does not increase physical resolution.

Projects stores survey arrays, notes, gate, shift, threshold and navigation locally in IndexedDB. Only save data suitable for this browser profile and origin. Other pages on the same origin may access it. Clearing browser data can remove projects. Keep original survey files separately.

## Window maps and matching (3.1)

Open **Window maps** and set up to eight independent W1–W8 intervals. Absolute limits are survey times in ms. Seabed limits are signed offsets in ms added to a common time or each trace's baseline seabed pick. For example, 20 to 120 with a pick at 1320 covers 1340–1440 ms. Import picks as CSV with optional header `trace,time_ms` (1-based acquisition order) or `inline,crossline,time_ms` (unique header pairs). CSV import leaves gaps open. Use Auto track in Sections for detection and interpolation.

Choose Off to map without matching, or select one window to train a shared operator. Click Apply windows or Apply operator, then select the display window and attribute. Each map pair shares a color scale. The Sections shift carries over, but its time gate is independent. Endpoints are inclusive, rounded inward. Missing picks and incomplete windows are excluded from both sides. For a filter with 2r+1 taps, the shifted monitor must also have r available samples on either side. Filtering can use context just outside the window. Leave a gap between training and validation to avoid shared context.

The 1D operator minimizes squared amplitude error across the selected training traces with a diagonal load equal to the damping percentage of the mean normal-matrix diagonal. The application is y[j] = sum over lag p of h[p] times Monitor[j − shift − p], with shift and lag expressed in samples. Coefficients are exported in increasing lag order with times in ms. A one-tap operator fits a gain. Do not assume reduced training NRMS indicates improved repeatability elsewhere. Train outside the production interval to reduce the risk of removing genuine time-lapse changes.

The FIR applies in Window maps and the 4D analysis workspace. The original Sections, spectra and trace QC use the global shift without FIR filtering. Export all window results as CSV and download each operator from its display window. Projects store definitions and picks. Maps recalculate on reopening. Run `node windowing.test.js` for the synthetic recovery test.

## Operator spectra (3.2)

Window maps remains available alongside 4D analysis. Set windows opens the interval editor. The 1D matching operator dialog previews the filter for the selected display window. Cancel or Escape restores the prior setup. Apply operator recalculates the maps. Use the Sections tab for the separate bulk shift.

Mixed phase fits a real centered FIR with unconstrained lag coefficients. Symmetric fits an even impulse response whose real transfer function permits 0° and 180° phase. A single tap is gain only. Both models use the same regularized least-squares objective. The displayed amplitude is the linear magnitude of H(f) = Σ h[k] exp(−2πifkΔt), with centered lag k and Δt in seconds. Phase is the wrapped argument in degrees. The plots and Spectra CSV sample 513 frequencies from DC through Nyquist. Phase is omitted at or below 1e−10 of peak amplitude. Bulk shift is reported separately. These are operator spectra, distinct from the selected trace spectra.

## 3.3 · Section interpretation

In Sections use Focus mode and switch layouts without changing the gate. Hover to read baseline, shifted monitor and difference. Enable Pick horizon and click in any section. Peak or trough snapping searches four samples each side on that displayed panel. One pick is kept per original trace at displayed time. Since 4.2, picks persist when you save a project. Unsaved picks clear when loading another pair. Export Picks CSV and load it in Set windows as a reference surface. Missing traces are excluded. Stop picking with Escape.

In Import select Vp CSV. Provide two positive velocity grids (m/s), depth cells in rows from shallow to deep, with uniform depth and trace spacing. First sample is the time at the top of the grid. Outputs are cropped to common two-way time. Constant-density normal-incidence reflection coefficients are evaluated at layer boundaries with a zero-phase Ricker wavelet. Gaussian mode then smooths laterally with local standard deviation Vp/(4f), truncated at three standard deviations and normalized at edges. This is an analytical resolution approximation. It does not simulate acquisition, ray bending, migration or multiples. Both the response and kernel can change between surveys. Use 1D for comparison. Verify trace registration and sampling before interpreting differences.


## 4.2 · 4D analysis

Select a survey interval and attribute. Click a map bin to inspect the baseline, monitor and difference on one amplitude scale, the local lag function and the linked seismic line. Change the orientation or move through neighboring lines. In a 2D section the map is one row of traces. Axes are ordered header bins, without physical distance scaling. Positive residual delay means later monitor arrivals. A positive applied bulk shift delays the monitor before analysis.

The delay estimator uses centered normalized cross-correlation of B(t) and M(t+lag) on a common interior. Both ends are trimmed by the lag radius. The reported peak correlation is sampled. Delay uses a three-point parabolic refinement. Fewer than eight interior samples, missing variance, boundary peaks, flat peaks, competing maxima within 0.02, and subthreshold correlations are flagged. Delay QC suppresses the displayed and exported delay only. No spatial regularization or automatic time warping is performed. Zero-lag similarity uses the original uncentered dot-product convention. RMS change is 100 times the RMS ratio minus 100. The RMS of the difference is in input amplitude units.

Map clipping changes color limits only. Signed limits are symmetric about zero. Drag a rectangle to restrict the histogram and percentiles to a region. Map limits, training and pooled metrics remain survey-wide. Trace CSV includes QC and region membership. Run JSON includes operator taps, gate definitions, stage, picks used as time references, settings and pooled comparisons. Retain the original surveys to reproduce the run.

Fit in a stable interval. Validation flags sample overlap including both FIR margins on common traces. Disjoint support does not certify geologic independence. Window edits and bulk shift changes clear the FIR. Project saves retain the current coefficients, horizon picks and display settings without training again. Older projects without coefficients reopen unfiltered. A matching filter can attenuate real reservoir change. Check an interval outside the training support before interpreting the difference.

Run node science.test.js, node matching.test.js and node reader.test.js. Synthetic time shift tests use a deterministic band-limited pulse and verify sub-sample delay recovery under gain and DC offset. No field-data performance is implied.

### Differential delay

With two or more windows the default display is interval delay minus reference delay in milliseconds. Select a different reference to test its influence. Both traces must pass the delay screening in their respective windows. The lag plot and waveform overlay show the selected interval. A spatially common time shift can cancel in this subtraction. A localized anomaly alone is insufficient evidence of reservoir compaction or velocity change. The demonstration defaults to W2 minus W1 and leaves a guard interval between them.

## 5.0 · Statistical wavelets

Wavelets estimates an average signature from complete, energetic pairs in one interval across the survey, the map ROI or the active trace. Each trace is demeaned and Hann tapered. The RMS of single-sided amplitude spectra is synthesized with an assumed common constant phase and a shared peak scale. The extraction assumes approximately white reflectivity. Spectral coloration from geology or noise can bias the result. These are estimates, not absolute source signatures. The optional filtered monitor is the convolution of its estimate with the selected matching FIR. The separate bulk shift is excluded. Displayed peaks and contiguous −3 dB bands describe the finite displayed wavelets. Phase below one percent of the largest spectral amplitude is masked. Use node signature.test.js for numerical checks.
