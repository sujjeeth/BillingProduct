# UI, theme and motion

The 1440px dashboard uses the approved navy navigation, pale workspace, compact cards, blue actions and a two-column financial summary. Headings, grouped links and Indian currency formatting make the dashboard readable. The phone directory reorganizes summaries into two columns and retains a horizontally scrollable table. The rightmost fee column is clipped inside the table at 390px, so mobile users need an obvious scrolling affordance and access to identity columns while scrolling.

The value labeled Total fees assigned is net of concessions. Correct that label and expose gross and net before adding new charts. Separate the selected calendar period, academic year and current account position in captions. The footer, dense controls and table labels need a touch-target review. The accessibility scan found low contrast on Students and notification preferences.

The root layout installs the single next-themes provider. The recheck confirmed the System preference resolved to dark and captured the dashboard. The initial sign-in automation timed out on a dark-menu item. Direct preference resolution and keyboard menu selection have different evidence. Print CSS uses independent paper colors. Dark and light PDFs, toast contrast, tooltips, every chart and first-paint flicker still need manual inspection.

The application uses Motion and CSS transitions for sheets, menus and section entrance, plus global reduced-motion overrides. Chrome exercised reduced-motion preference during route checks. Frame pacing, transition cancellation and accidental form remounts were not measured.

[Desktop dashboard](evidence/dashboard-1440.png) · [System dark dashboard](evidence/dashboard-system-dark.png) · [Phone student directory](evidence/students-390.png) · [Monthly report](evidence/reports-monthly-1440.png)
