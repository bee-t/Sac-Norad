// Full English & Finnish localization dictionary for Sac-Norad FTIR Talc Analysis Lab

export const FTIR_I18N = {
  en: {
    page_title: 'FTIR Talc Analysis Lab — Sac-Norad',
    back_home: '← Sac-Norad',
    local_pill: '100% Local · Offline Ready',
    app_title: 'FTIR Talc Analysis',
    app_caption: 'Explore spectral indicators of silicate bonding as nominal Mg/Si ratio and additives change.',
    scientific_info:
      'FTIR does <strong>not</strong> directly measure elemental Mg/Si. Results describe spectral bands and possible bonding-environment changes. Phase identity and composition require complementary validation.',

    // Sidebar 1: Data
    sec_data: '1 · Data',
    use_demo: 'Use demonstration dataset',
    use_demo_help: 'Loads the included demo_talc_ftir.csv example.',
    upload_label: 'Upload spectra',
    upload_help: 'Wide tables and ordinary two-column spectra (.csv, .txt, .xlsx, .xls) are accepted.',
    upload_btn: 'Choose spectrum files',
    clear_uploads: 'Clear uploads',

    // Sidebar 2: Preprocessing
    sec_pre: '2 · Preprocessing',
    als_label: 'ALS baseline correction',
    als_help: 'Estimates a slowly varying background and subtracts it.',
    als_lam: 'ALS smoothness λ',
    als_p: 'ALS asymmetry p',
    sg_label: 'Savitzky–Golay smoothing',
    sg_win: 'Smoothing window',
    sg_poly: 'Polynomial order',
    norm_label: 'Normalization',
    norm_help: 'Keep None when comparing absolute signal intensity.',
    norm_none: 'None',
    norm_max: 'Maximum',
    norm_vec: 'Vector',
    atr_label: 'First-order ATR frequency correction',
    atr_help: 'Exploratory only. Instrument-specific optical constants are needed for quantitative ATR correction.',
    prom_label: 'Peak detection sensitivity',
    prom_help: 'Relative prominence. Higher values detect fewer peaks.',

    // Section A
    sec_a: 'A. Spectra and sample information',
    spectra_detected: '{N} spectra detected',
    wn_col: 'Wavenumber column',
    int_cols: 'Intensity columns',
    select_all: 'All detected',
    select_none: 'Clear',
    auto_note: 'Automatic detection excludes columns labelled as intensity/wavenumber derivatives. Change the selection if needed.',
    sample_name: 'Sample name',
    nominal_mgsi: 'Nominal Mg/Si',
    additive: 'Additive',
    additive_conc: 'Additive conc.',
    method: 'Method',
    method_atr: 'ATR diamond',
    method_kbr: 'KBr pellet',
    input_signal: 'Input signal',
    mode_abs: 'Absorbance',
    mode_tfrac: 'Transmittance (fraction)',
    mode_tpct: 'Transmittance (%)',
    empty_sources: 'Upload a spectrum or enable the demonstration dataset.',
    no_valid_spectra: 'No valid spectra remain after numeric conversion. Check the selected columns.',
    mixed_methods_warn:
      'ATR and KBr spectra are shown together for visual review only. Do not use their absolute areas in one quantitative comparison without validated method-specific correction.',

    // Section B
    sec_b: 'B. Editable spectral regions',
    col_region: 'Region',
    col_lo: 'Lower_cm-1',
    col_hi: 'Upper_cm-1',
    add_region: '+ Add region',
    reset_regions: 'Reset defaults',
    analyze_btn: 'Analyze spectra',
    analyzing: 'Analyzing…',

    // Section C & Tabs
    sec_c: 'C. Results',
    tab_spectra: 'Spectra',
    tab_metrics: 'Peak metrics',
    tab_comparison: 'Comparison',
    tab_deconv: 'Deconvolution',
    tab_interp: 'Spectral interpretation',
    tab_export: 'Export',

    // Tab 0: Spectra
    display_label: 'Display',
    view_raw: 'Raw',
    view_corr: 'Baseline-corrected',
    view_proc: 'Processed / normalized',
    highlight_regions: 'Highlight regions',
    download_png: 'Download graph (PNG)',
    reset_zoom: 'Reset zoom',
    zoom_hint: 'Drag to zoom · Double-click to reset · Click legend to toggle',
    axis_wn: 'Wavenumber (cm⁻¹)',
    axis_int: 'Intensity / absorbance',
    legend_sample: 'Sample',
    title_raw: 'Raw spectra',
    title_corr: 'Baseline-corrected spectra',
    title_proc: 'Processed / normalized spectra',

    // Tab 1: Peak metrics
    baseline_warn_count: '{N} region result(s) have baseline/integration warnings. Inspect the spectrum before interpretation.',

    // Tab 2: Comparison
    samples_compare: 'Samples to compare',
    metric_label: 'Metric',
    region_label: 'Region',
    ratio_col: 'Area ratio 1000–1100 / 900–1000',

    // Tab 3: Deconvolution
    spectrum_label: 'Spectrum',
    fit_region_label: 'Fit region',
    peak_shape: 'Peak shape',
    n_components: 'Number of components',
    fit_btn: 'Fit overlapping peaks',
    fitting: 'Fitting…',
    observed: 'Observed',
    component: 'Component',
    combined_fit: 'Combined fit',
    residuals_title: 'Residuals',
    deconv_warn:
      'Mathematical components are not automatic chemical assignments. Treat assignments as tentative until experimentally validated.',
    deconv_prompt: 'Choose a spectrum, region, peak shape, and number of components, then click “Fit overlapping peaks”.',

    // Tab 4: Spectral interpretation
    interp_heading: 'Direct observations, possible interpretations, and validation needs',
    interp_obs_pos:
      'Direct observation: the main Si-O-region maxima span {MIN}–{MAX} cm⁻¹ across the selected spectra.',
    interp_obs_ratio:
      'Direct observation: the 1000–1100 / 900–1000 cm⁻¹ positive-area ratio spans {MIN}–{MAX}.',
    interp_possible:
      'Possible interpretation: shifts, broadening, or redistribution between high- and low-wavenumber silicate regions may indicate changes in Si–O bonding environments or structural disorder.',
    interp_hypothesis:
      'Hypothesis requiring validation: unusually strong higher-wavenumber contributions may be consistent with silica-rich environments, but FTIR alone cannot establish a secondary phase or elemental Mg/Si ratio.',

    // Tab 5: Export
    download_zip: 'Download Analysis Report (.zip)',
    building_zip: 'Building Excel, PDF & PNG bundle…',
    export_caption:
      'The ZIP contains Talc_FTIR_Analysis.xlsx (6 styled sheets), Talc_FTIR_Report.pdf (landscape A4), and Talc_FTIR_Overlay.png.',
    export_xlsx_only: 'Excel only (.xlsx)',
    export_pdf_only: 'PDF only (.pdf)',
    summary_samples: 'Analyzed spectra',
    summary_regions: 'Spectral regions',
    summary_warnings: 'Warnings',
    summary_ratio: 'Si-O area ratio range',

    // Passcode lock screen
    lock_title: 'Protected Workspace',
    lock_sub: 'Enter the access passcode to decrypt the dataset and open the FTIR Analysis Lab locally in your browser.',
    lock_placeholder: 'Access passcode',
    lock_btn: 'Unlock Lab',
    lock_unlocking: 'Decrypting locally…',
    lock_wrong: 'Incorrect passcode. Please try again.',
    lock_missing: 'Encrypted dataset (demo_talc_ftir.enc) not found yet.',
    lock_note: 'AES-256-GCM · PBKDF2 310k · Decrypted 100% locally in browser RAM',
    lock_action: 'Lock',
  },

  fi: {
    page_title: 'FTIR-talkkianalyysi — Sac-Norad',
    back_home: '← Sac-Norad',
    local_pill: '100 % paikallinen · Offline-valmis',
    app_title: 'FTIR-talkkianalyysi',
    app_caption: 'Tutki silikaattisidosten spektri-indikaattoreita nimellisen Mg/Si-suhteen ja lisäaineiden muuttuessa.',
    scientific_info:
      'FTIR <strong>ei</strong> mittaa suoraan alkuaineiden Mg/Si-suhdetta. Tulokset kuvaavat spektrivöitä ja mahdollisia sidosympäristön muutoksia. Faasin tunnistaminen ja koostumus vaativat täydentävää validointia.',

    // Sidebar 1: Data
    sec_data: '1 · Aineisto',
    use_demo: 'Käytä esimerkkidataa',
    use_demo_help: 'Lataa mukana tulevan demo_talc_ftir.csv -esimerkkitiedoston.',
    upload_label: 'Lataa spektrit',
    upload_help: 'Laajat taulukot ja tavalliset kaksisarakkeiset spektrit (.csv, .txt, .xlsx, .xls) tuetaan.',
    upload_btn: 'Valitse spektritiedostot',
    clear_uploads: 'Tyhjennä ladatut',

    // Sidebar 2: Preprocessing
    sec_pre: '2 · Esikäsittely',
    als_label: 'ALS-perusviivakorjaus',
    als_help: 'Arvioi hitaasti muuttuvan taustan ja vähentää sen spektristä.',
    als_lam: 'ALS-sileys λ',
    als_p: 'ALS-epäsymmetria p',
    sg_label: 'Savitzky–Golay-tasoitus',
    sg_win: 'Tasoitusikkuna',
    sg_poly: 'Polynomin aste',
    norm_label: 'Normalisointi',
    norm_help: 'Pidä asetus ”Ei mitään”, kun vertailet absoluuttista signaali-intensiteettiä.',
    norm_none: 'Ei mitään',
    norm_max: 'Maksimi',
    norm_vec: 'Vektori (L2)',
    atr_label: 'Ensimmäisen asteen ATR-taajuuskorjaus',
    atr_help: 'Vain tutkivaan käyttöön. Kvantitatiivinen ATR-korjaus vaatii laitekohtaiset optiset vakiot.',
    prom_label: 'Piikkien tunnistusherkkyys',
    prom_help: 'Suhteellinen prominenssi. Suuremmat arvot tunnistavat vähemmän piikkejä.',

    // Section A
    sec_a: 'A. Spektrit ja näytetiedot',
    spectra_detected: '{N} spektriä tunnistettu',
    wn_col: 'Aaltolukusarake',
    int_cols: 'Intensiteettisarakkeet',
    select_all: 'Kaikki tunnistetut',
    select_none: 'Tyhjennä',
    auto_note: 'Automaattinen tunnistus ohittaa intensiteetti/aaltoluku-derivaattasarakkeet. Muuta valintaa tarvittaessa.',
    sample_name: 'Näytteen nimi',
    nominal_mgsi: 'Nimellinen Mg/Si',
    additive: 'Lisäaine',
    additive_conc: 'Lisäaineen pit.',
    method: 'Menetelmä',
    method_atr: 'ATR-timantti',
    method_kbr: 'KBr-tabletti',
    input_signal: 'Syötesignaali',
    mode_abs: 'Absorbanssi',
    mode_tfrac: 'Transmittanssi (osuus)',
    mode_tpct: 'Transmittanssi (%)',
    empty_sources: 'Lataa spektri tai ota esimerkkidata käyttöön.',
    no_valid_spectra: 'Numeerisen muunnoksen jälkeen ei jäänyt kelvollisia spektrejä. Tarkista valitut sarakkeet.',
    mixed_methods_warn:
      'ATR- ja KBr-spektrit näytetään yhdessä vain visuaalista tarkastelua varten. Älä vertaile niiden absoluuttisia pinta-aloja kvantitatiivisesti ilman validoitua menetelmäkohtaista korjausta.',

    // Section B
    sec_b: 'B. Muokattavat spektrialueet',
    col_region: 'Alue',
    col_lo: 'Alaraja (cm⁻¹)',
    col_hi: 'Yläraja (cm⁻¹)',
    add_region: '+ Lisää alue',
    reset_regions: 'Palauta oletukset',
    analyze_btn: 'Analysoi spektrit',
    analyzing: 'Analysoidaan…',

    // Section C & Tabs
    sec_c: 'C. Tulokset',
    tab_spectra: 'Spektrit',
    tab_metrics: 'Piikkimetriikka',
    tab_comparison: 'Vertailu',
    tab_deconv: 'Dekonvoluutio',
    tab_interp: 'Spektritulkinta',
    tab_export: 'Vienti',

    // Tab 0: Spectra
    display_label: 'Näytä',
    view_raw: 'Raaka',
    view_corr: 'Perusviivakorjattu',
    view_proc: 'Käsitelty / normalisoitu',
    highlight_regions: 'Korosta alueet',
    download_png: 'Lataa kuvaaja (PNG)',
    reset_zoom: 'Nollaa zoom',
    zoom_hint: 'Vedä zoomataksesi · Kaksoisnapsauta nollataksesi · Napsauta selitettä piilottaaksesi',
    axis_wn: 'Aaltoluku (cm⁻¹)',
    axis_int: 'Intensiteetti / absorbanssi',
    legend_sample: 'Näyte',
    title_raw: 'Raakaspektrit',
    title_corr: 'Perusviivakorjatut spektrit',
    title_proc: 'Käsitellyt / normalisoidut spektrit',

    // Tab 1: Peak metrics
    baseline_warn_count: '{N} aluetuloksessa on perusviiva- tai integrointivaroituksia. Tarkista spektri ennen tulkintaa.',

    // Tab 2: Comparison
    samples_compare: 'Vertailtavat näytteet',
    metric_label: 'Suure',
    region_label: 'Alue',
    ratio_col: 'Pinta-alasuhde 1000–1100 / 900–1000',

    // Tab 3: Deconvolution
    spectrum_label: 'Spektri',
    fit_region_label: 'Sovitusalue',
    peak_shape: 'Piikkimuoto',
    n_components: 'Komponenttien määrä',
    fit_btn: 'Sovita päällekkäiset piikit',
    fitting: 'Sovitetaan…',
    observed: 'Havaittu',
    component: 'Komponentti',
    combined_fit: 'Yhdistetty sovitus',
    residuals_title: 'Jäännökset',
    deconv_warn:
      'Matemaattiset komponentit eivät ole automaattisia kemiallisia kohdistuksia. Pidä kohdistuksia alustavina, kunnes ne on kokeellisesti validoitu.',
    deconv_prompt: 'Valitse spektri, alue, piikkimuoto ja komponenttien määrä ja napsauta ”Sovita päällekkäiset piikit”.',

    // Tab 4: Spectral interpretation
    interp_heading: 'Suorat havainnot, mahdolliset tulkinnat ja validointitarpeet',
    interp_obs_pos:
      'Suora havainto: pääasiallisen Si–O-alueen huippukohdat ulottuvat välille {MIN}–{MAX} cm⁻¹ valituissa spektreissä.',
    interp_obs_ratio:
      'Suora havainto: 1000–1100 / 900–1000 cm⁻¹ positiivisen pinta-alan suhde vaihtelee välillä {MIN}–{MAX}.',
    interp_possible:
      'Mahdollinen tulkinta: siirtymät, leveneminen tai uudelleenjakautuminen korkean ja matalan aaltoluvun silikaattialueiden välillä voivat viitata muutoksiin Si–O-sidosympäristöissä tai rakenteelliseen epäjärjestykseen.',
    interp_hypothesis:
      'Validointia vaativa hypoteesi: poikkeuksellisen voimakkaat korkeamman aaltoluvun osuudet voivat sopia piidioksidirikkaisiin ympäristöihin, mutta pelkkä FTIR ei voi todistaa toissijaista faasia tai alkuaineiden Mg/Si-suhdetta.',

    // Tab 5: Export
    download_zip: 'Lataa analyysiraportti (.zip)',
    building_zip: 'Luodaan Excel-, PDF- ja PNG-pakettia…',
    export_caption:
      'ZIP-paketti sisältää Talc_FTIR_Analysis.xlsx (6 muotoiltua välilehteä), Talc_FTIR_Report.pdf (vaaka-A4) ja Talc_FTIR_Overlay.png.',
    export_xlsx_only: 'Vain Excel (.xlsx)',
    export_pdf_only: 'Vain PDF (.pdf)',
    summary_samples: 'Analysoidut spektrit',
    summary_regions: 'Spektrialueet',
    summary_warnings: 'Varoitukset',
    summary_ratio: 'Si–O pinta-alasuhde',

    // Passcode lock screen
    lock_title: 'Suojattu työtila',
    lock_sub: 'Syötä pääsykoodi purkaaksesi aineiston salauksen ja avataksesi FTIR-analyysilaboratorion paikallisesti selaimessa.',
    lock_placeholder: 'Pääsykoodi',
    lock_btn: 'Avaa laboratorio',
    lock_unlocking: 'Puretaan salausta paikallisesti…',
    lock_wrong: 'Väärä pääsykoodi. Yritä uudelleen.',
    lock_missing: 'Salattua aineistoa (demo_talc_ftir.enc) ei vielä löytynyt.',
    lock_note: 'AES-256-GCM · PBKDF2 310k · Puretaan 100 % paikallisesti selaimen muistissa',
    lock_action: 'Lukitse',
  },
};

export function createTranslator(getLang) {
  return (key, vars = null) => {
    const lang = getLang();
    let str = (FTIR_I18N[lang] && FTIR_I18N[lang][key]) || FTIR_I18N.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  };
}
