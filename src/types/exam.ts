export type RelationOp = '<' | '>' | '≤' | '≥' | '≠';

export interface SlotRelation {
  op: RelationOp;
  targetType: 'slot' | 'number';
  targetSlotId?: string;
  targetValue?: number;
}

export interface SlotConfig {
  min: number;
  max: number;
  allowNegative: boolean;
  allowZero: boolean;
  parity: 'any' | 'even' | 'odd';
  relations: SlotRelation[];
  /** Optional explicit discrete list of allowed random values (overrides min..max when non-empty; still excludes 1) */
  allowedValues?: number[];
}

export type MathNode =
  | { id: string; type: 'slot'; label: string; config: SlotConfig }
  | { id: string; type: 'number'; value: string }
  | { id: string; type: 'var'; symbol: string }
  | { id: string; type: 'op'; symbol: string }
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'fraction'; num: MathNode[]; den: MathNode[] }
  | { id: string; type: 'power'; base: MathNode[]; exp: MathNode[] }
  | { id: string; type: 'subscript'; base: MathNode[]; sub: MathNode[] }
  | { id: string; type: 'sqrt'; index?: MathNode[]; radicand: MathNode[] }
  | { id: string; type: 'parens'; style: '()' | '[]' | '{}' | '||'; content: MathNode[] }
  | { id: string; type: 'factorial'; content: MathNode[] }
  | {
      id: string;
      type: 'integral';
      definite: boolean;
      lower: MathNode[];
      upper: MathNode[];
      integrand: MathNode[];
      variable: 'x' | 'y' | 't';
    }
  | {
      id: string;
      type: 'derivative';
      kind: 'first' | 'second' | 'partial';
      variable: 'x' | 'y' | 't';
      expr: MathNode[];
    }
  | {
      id: string;
      type: 'sum';
      indexVar: 'i' | 'k' | 'n';
      lower: MathNode[];
      upper: MathNode[];
      term: MathNode[];
    }
  | {
      id: string;
      type: 'product';
      indexVar: 'i' | 'k' | 'n';
      lower: MathNode[];
      upper: MathNode[];
      term: MathNode[];
    }
  | {
      id: string;
      type: 'limit';
      variable: 'x' | 'n' | 'h';
      approach: MathNode[];
      expr: MathNode[];
    }
  | { id: string; type: 'log'; kind: 'log' | 'ln'; base?: MathNode[]; arg: MathNode[] }
  | { id: string; type: 'trig'; fn: 'sin' | 'cos' | 'tan' | 'csc' | 'sec' | 'cot'; arg: MathNode[] }
  | {
      id: string;
      type: 'matrix2';
      a: MathNode[];
      b: MathNode[];
      c: MathNode[];
      d: MathNode[];
    }
  | {
      id: string;
      type: 'system';
      eq1: MathNode[];
      eq2: MathNode[];
      eq3?: MathNode[];
    };

export type OptionLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export type AnswerMode = 'auto' | 'manual' | 'open';

export interface ManualOption {
  letter: OptionLetter;
  text: string;
}

export type GeometryFigureId =
  | 'square'
  | 'rectangle'
  | 'triangle'
  | 'right-triangle'
  | 'parallelogram'
  | 'trapezoid'
  | 'rhombus'
  | 'circle'
  | 'sector'
  | 'regular-pentagon'
  | 'regular-hexagon'
  | 'cube'
  | 'rectangular-prism'
  | 'triangular-prism'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'hemisphere'
  | 'square-pyramid'
  | 'triangular-pyramid';

export type GeometryDimension = '2d' | '3d';
export type FigureSize = 'sm' | 'md' | 'lg';
export type FigureAlign = 'left' | 'center';

export type FigureMetricId =
  | 'area'
  | 'perimeter'
  | 'volume'
  | 'surfaceArea'
  | 'lateralArea'
  | 'hypotenuse'
  | 'arcLength'
  | 'slantHeight';

export type FigureUnit = '' | 'u' | 'mm' | 'cm' | 'm';

export interface FigureParamConfig {
  mode: 'fixed' | 'random';
  min?: number;
  max?: number;
  parity?: 'any' | 'even' | 'odd';
  /** Optional explicit discrete value list (overrides min..max when non-empty; still excludes 1) */
  allowedValues?: number[];
}

export interface QuestionFigure {
  id: GeometryFigureId;
  /** Optional custom dimension label overrides keyed by param key (e.g. { b: '12 cm', h: '8 cm' }) */
  labels: Record<string, string>;
  /** Optional per-parameter fixed/random configuration keyed by param key */
  paramConfigs?: Record<string, FigureParamConfig>;
  /** Optional measurement unit applied to random values and computed answers */
  unit?: FigureUnit;
  /** Optional formula metric used for automatic multiple-choice evaluation */
  evaluateMetric?: FigureMetricId;
  /** Formatting mode for circular figures using π */
  piMode?: 'decimal' | 'exactPi';
  /** Optional short caption printed under the figure */
  caption?: string;
  size: FigureSize;
  align: FigureAlign;
  /** Whether to draw dimension labels on the figure (default true) */
  showLabels?: boolean;
  /** Whether to apply subtle geometric shading to faces (default false) */
  shaded?: boolean;
}

export interface GraphCurve {
  id: string;
  /** Safe math expression in x, e.g. "x^2 - 4", "sin(x)", "2x + 1" */
  expression: string;
  /** Optional short label shown in legend, e.g. "f(x)" or "L1" */
  label?: string;
  style?: 'solid' | 'dashed';
  color?: 'black' | 'navy' | 'muted';
}

export interface GraphPoint {
  id: string;
  x: number;
  /** Optional slot label (e.g. "A") bound to this point's x coordinate */
  xSlot?: string;
  /** Optional y; when omitted, snaps to curves[0](x) */
  y?: number;
  /** Optional slot label (e.g. "B") bound to this point's y coordinate */
  ySlot?: string;
  label?: string;
  /** Hollow white-filled point for removable discontinuities / limits */
  hollow?: boolean;
}

export interface GraphShadedArea {
  curveIndex: number;
  a: number;
  b: number;
  /** Optional slot label (e.g. "A") bound to lower limit a */
  aSlot?: string;
  /** Optional slot label (e.g. "B") bound to upper limit b */
  bSlot?: string;
}

export interface GraphTangentLine {
  curveIndex: number;
  x0: number;
  /** Optional slot label (e.g. "A") bound to point of tangency x₀ */
  x0Slot?: string;
}

export interface QuestionGraph {
  curves: GraphCurve[];
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xStep: number;
  yStep: number;
  showGrid?: boolean;
  showAxes?: boolean;
  showNumbers?: boolean;
  showLabels?: boolean;
  /** Optional shaded integral area between x = a and x = b */
  shadedArea?: GraphShadedArea;
  /** Optional tangent line drawn at x = x0 */
  tangentLine?: GraphTangentLine;
  /** Optional custom plotted points / hollow discontinuities */
  points?: GraphPoint[];
  /** Automatically mark intersections between the first two curves (systems of equations) */
  autoIntersections?: boolean;
  /** Optional short caption printed beneath the graph */
  caption?: string;
  /** Automatically re-fit axis bounds around curves, shaded area, and points for each generated version */
  autoFitBounds?: boolean;
  /** Automatically derive curves and integral/system overlays from the question's math expression */
  syncWithExpression?: boolean;
  size: FigureSize;
  align: FigureAlign;
}

export interface Question {
  id: string;
  statement: string;
  expression: MathNode[];
  /** Optional 2D or 3D geometric figure attached to this question */
  figure?: QuestionFigure;
  /** Optional Cartesian graph for calculus or graphing equations */
  graph?: QuestionGraph;
  points: number;
  workSpaceLines: number;
  answerMode: AnswerMode;
  manualOptions: ManualOption[];
  manualCorrect: OptionLetter;
  /** Optional note shown only on the Teacher Answer Key PDF */
  teacherNote: string;
  /** Optional subject/topic tag shown concisely for mixed-subject exams */
  subjectTag?: string;
  /** Optional title for a reading passage, poem, or case study attached to this question */
  contextTitle?: string;
  /** Optional reading passage or case context printed above the question statement */
  contextText?: string;
  /** Optional section heading shown right before this question */
  sectionTitle?: string;
  /** When true, prints a standalone "DETÉNGASE" stop sheet after this question */
  stopAfter?: boolean;
  /** Optional custom instruction shown under "DETÉNGASE" */
  stopMessage?: string;
}

export type CoverStyle = 'minimal' | 'academic' | 'editorial';

export type LogoAlign =
  | 'left'
  | 'center'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export type CoverTextFont =
  | 'serif'
  | 'sans'
  | 'mono'
  | 'playfair'
  | 'merriweather'
  | 'garamond'
  | 'cinzel'
  | 'serifa'
  | 'rockwell'
  | 'inter'
  | 'montserrat'
  | 'oswald'
  | 'raleway'
  | 'jetbrains'
  | 'spacemono'
  | 'americantypewriter'
  | 'abril'
  | 'caveat'
  | 'dancing';

export type CoverTextAlign = 'left' | 'center' | 'right';

export type CoverTextKey = 'institution' | 'title' | 'subtitle' | 'instructions';

export interface CoverTextStyle {
  font: CoverTextFont;
  sizePt: number;
  align: CoverTextAlign;
  bold?: boolean;
}

export interface CoverTypography {
  institution: CoverTextStyle;
  title: CoverTextStyle;
  subtitle: CoverTextStyle;
  instructions: CoverTextStyle;
}

export interface CoverLogo {
  id: string;
  dataUrl: string;
  name: string;
  /** Height in millimeters on printed cover (10..48) */
  sizeMm: number;
  align: LogoAlign;
  /** Optional natural width / height ratio for exact aspect-preserved clamping */
  aspectRatio?: number;
}

export interface CoverFieldConfig {
  id: string;
  label: string;
  enabled: boolean;
}

export type CoverExtraTextPosition = 'header' | 'after-institution' | 'footer';

export interface CoverExtraText {
  id: string;
  text: string;
  style: CoverTextStyle;
  position: CoverExtraTextPosition;
}

export interface CoverConfig {
  institution: string;
  title: string;
  subtitle: string;
  author: string;
  date: string;
  duration: string;
  totalScoreLabel: string;
  instructions: string;
  style: CoverStyle;
  /** Per-element typography (font, size in pt, alignment) */
  typography: CoverTypography;
  /** Optional custom extra text blocks placed on the cover */
  extraTexts?: CoverExtraText[];
  /** Legacy single logo field kept optional only for migration */
  logoDataUrl?: string | null;
  logos: CoverLogo[];
  studentFields: CoverFieldConfig[];
  showVersionCode: boolean;
  answerSheetInstructions: string;
}

export type PdfMathFont = 'serif' | 'sans' | 'mono';

export type PdfSealColorMode = 'auto' | 'exam' | 'custom';

export type BubbleSheetShape = 'circle' | 'rounded' | 'square';
export type BubbleSheetColumnsMode = 'auto' | 1 | 2 | 3 | 4 | 5;
export type BubbleSheetHeaderAlign = 'left' | 'center';

export interface BubbleSheetDesignConfig {
  // Custom texts
  title: string;
  keyTitle: string;
  subtitle: string;
  idBoxLabel: string;
  footerLabel: string;

  // Visibility toggles
  showSubtitle: boolean;
  showIdBox: boolean;
  showIdBoxBorder: boolean;
  showStudentBox: boolean;
  showStudentName: boolean;
  showStudentMatricula: boolean;
  showStudentGroup: boolean;
  showStudentDate: boolean;
  showStudentSignature: boolean;
  showExampleRow: boolean;
  showInstructions: boolean;
  showHeaderDivider: boolean;
  showGridHeader: boolean;
  showZebraStripes: boolean;
  showRowDividers: boolean;
  showBubbleLetters: boolean;
  showFiducials: boolean;
  showFooter: boolean;
  showPageNumber: boolean;

  // Colors
  titleColor: string;
  textColor: string;
  secondaryTextColor: string;
  borderColor: string;
  dividerColor: string;
  headerBgColor: string;
  zebraBgColor: string;
  bubbleStrokeColor: string;
  bubbleLetterColor: string;
  filledBubbleColor: string;
  idBoxBgColor: string;
  idBoxBorderColor: string;

  // Typography & sizes
  titleFont: CoverTextFont;
  bodyFont: CoverTextFont;
  instructionsFont: CoverTextFont;
  titleSizePt: number;
  subtitleSizePt: number;
  instructionsSizePt: number;

  // Grid & bubble geometry (synced with OMR layout)
  columnsMode: BubbleSheetColumnsMode;
  bubbleScale: number;
  bubbleStrokeWidthMm: number;
  rowHeightMaxMm: number;
  bubbleShape: BubbleSheetShape;
  headerAlignment: BubbleSheetHeaderAlign;
}

export interface PdfDesignConfig {
  // Visibility toggles ("qué aparece y qué no")
  includeCover: boolean;
  includeBubbleSheet: boolean;
  showCoverMetadata: boolean;
  showCoverStudentBox: boolean;
  showCoverInstructions: boolean;
  showPageHeader: boolean;
  showPageFooter: boolean;
  showUniqueId: boolean;
  showSectionHeaders: boolean;
  showQuestionPoints: boolean;
  showQuestionDivider: boolean;
  showWorkSpaceLines: boolean;

  // Right-edge semicircular seal
  showRightEdgeSeal: boolean;
  sealColorMode: PdfSealColorMode;
  sealCustomColor: string;

  // Color palette ("color de letra")
  primaryTextColor: string;
  secondaryTextColor: string;
  accentColor: string;
  mathColor: string;
  coverTitleColor: string;
  dividerColor: string;

  // Typography ("tipografías")
  headingFont: CoverTextFont;
  bodyFont: CoverTextFont;
  mathFont: PdfMathFont;
  chromeFont: CoverTextFont;

  // Sizes, spacing & layout ("tamaños")
  statementSizePt: number;
  mathSizePt: number;
  optionsSizePt: number;
  sectionTitleSizePt: number;
  chromeSizePt: number;
  marginMm: number;
  questionGapMm: number;
  optionsGapMm: number;
  optionsColumns: 1 | 2;

  // Full customization for the answer sheet (Page 2 / OMR)
  bubbleSheet?: BubbleSheetDesignConfig;
}

export interface ExportSettings {
  versionCount: number;
  /** Number of individual single-exam PDFs inside each exported ZIP folder */
  examsPerFolder: number;
  optionCount: 4 | 5;
  paperSize: 'letter' | 'a4';
  seed: string;
  showOptionsOnExam: boolean;
}

export type ExamSubjectMode = 'math' | 'other' | 'mixed';

export interface Exam {
  id: string;
  createdAt: string;
  updatedAt: string;
  subjectMode?: ExamSubjectMode;
  subjectName?: string;
  cover: CoverConfig;
  questions: Question[];
  exportSettings: ExportSettings;
  pdfDesign?: PdfDesignConfig;
}

export interface GeneratedOption {
  letter: OptionLetter;
  label: string;
  isCorrect: boolean;
}

export interface GeneratedQuestion {
  questionId: string;
  number: number;
  statement: string;
  resolvedExpression: MathNode[];
  figure?: QuestionFigure;
  /** Optional Cartesian graph for calculus or graphing equations */
  graph?: QuestionGraph;
  /** Present when automatic multiple-choice options were evaluated from the attached figure */
  evaluatedFigureFormula?: {
    metricLabel: string;
    formulaText: string;
  };
  slotValues: Record<string, number>;
  points: number;
  workSpaceLines: number;
  options: GeneratedOption[];
  correctLetter: OptionLetter | null;
  correctLabel: string;
  evaluationStatus: 'exact' | 'manual' | 'open' | 'uncomputed';
  constraintWarning?: string;
  teacherNote: string;
  subjectTag?: string;
  contextTitle?: string;
  contextText?: string;
  sectionTitle?: string;
  stopAfter?: boolean;
  stopMessage?: string;
}

export interface GeneratedExamVersion {
  versionIndex: number;
  versionCode: string;
  /** Unique 5-character alphanumeric ID code printed discreetly on cover, bubble sheet, and key */
  uniqueCode: string;
  seed: string;
  questions: GeneratedQuestion[];
}

export interface AuthRecord {
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

export interface SlotPath {
  nodeId: string;
  containerKey: string;
}

export type WorkspaceTab = 'cover' | 'questions' | 'design' | 'preview' | 'export' | 'review';

export type DetectedBubbleMark = OptionLetter | 'blank' | 'multiple' | null;

export type ManualReviewDecision = 'correct' | 'incorrect' | 'pending';

export interface ServerGradedQuestion {
  number: number;
  points: number | null;
  isOpenEnded: boolean;
  statementSummary: string;
  detectedMark: DetectedBubbleMark;
  correctOption: OptionLetter | null;
  correctAnswerText: string | null;
}

export interface ServerReviewResponse {
  sheetExamCode: string | null;
  pdfExamCode: string | null;
  studentName: string | null;
  questions: ServerGradedQuestion[];
  notes: string | null;
}

export interface ReviewItem {
  number: number;
  points: number;
  isOpenEnded: boolean;
  statementSummary: string;
  detectedMark: DetectedBubbleMark;
  correctOption: OptionLetter | null;
  correctAnswerText: string | null;
  /** Exact match against Atenea's generated version vs extracted from uploaded PDF */
  source: 'exact' | 'pdf';
  /** Auto-graded correctness for objective items; null for open-ended items */
  autoCorrect: boolean | null;
  /** Teacher manual decision for open-ended items */
  manualDecision: ManualReviewDecision;
}

export type TemplateKind = 'exam' | 'cover';

export interface TemplateBase {
  id: string;
  name: string;
  description: string;
  kind: TemplateKind;
  builtIn?: boolean;
  createdAt: string;
  updatedAt: string;
  cover: CoverConfig;
}

export interface ExamTemplate extends TemplateBase {
  kind: 'exam';
  subjectMode?: ExamSubjectMode;
  subjectName?: string;
  questions: Question[];
  exportSettings: ExportSettings;
  pdfDesign?: PdfDesignConfig;
}

export interface CoverTemplate extends TemplateBase {
  kind: 'cover';
}

export type Template = ExamTemplate | CoverTemplate;

export const OPTION_LETTERS: OptionLetter[] = ['A', 'B', 'C', 'D', 'E'];
