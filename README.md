# Strata · 4D Repeatability Studio

Download index.html and open it in a modern browser. No server, dependencies or upload required. The opening example is synthetic.

Import two co-registered numeric CSV matrices with identical dimensions. Rows run from earliest to latest time and columns are traces in matching order. Omit headers, coordinates and blank cells. Enter the shared sample interval and first time in milliseconds. SEG-Y files require conversion first.

Pick a trace on any section. Display gain and palette only affect rendering. The difference is shifted monitor minus baseline. Positive shifts delay the monitor. Manual shifts trim the gate to valid overlap. Auto-align searches integer shifts up to ±10 samples or a quarter of the gate, whichever is smaller. It maximizes signed normalized correlation on a common interior window. After shifting, use Full range with shift zero to restore the original extent.

## QC definitions

For gated samples B and shifted M, aggregate results pool all traces before calculating metrics. Sparklines show individual trace values in acquisition order.

- NRMS (%) = 200 RMS(M − B) / (RMS(B) + RMS(M))
- Correlation = dot(B,M) / (norm(B) norm(M)), without mean subtraction
- Predictability (%) = 100 × correlation² at the applied shift. Polarity reversal can score 100%, so check signed correlation too.
- RMS ratio = RMS(M) / RMS(B)

Undefined metrics appear as dashes and blank CSV fields. Export QC writes pooled and per-trace results, gate and shift. Compare surveys over matching gates. Global alignment cannot distinguish acquisition timing from physical time changes. Validate results before interpretation.
