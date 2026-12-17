'use client'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead, SimNote, Stat } from '@/components/ops/kit'
import { useApi } from '@/lib/use-api'

const NICE: Record<string, string> = {
  min_rating: 'Worst dish rating (shrunk)',
  mean_rating: 'Average dish rating (shrunk)',
  rating_confidence: 'How many ratings we have',
  dislike_hit: 'Has a dish the student dislikes',
  dislike_share: 'Share of disliked dishes',
  dislike_x_low_rating: 'Disliked and low-rated',
  is_dinner: 'Dinner (vs lunch)',
  is_weekend: 'Weekend',
  skip_history: 'Student’s past skip rate'
}
const MODELS: Record<string, string> = { production_lr: 'Logistic regression (live)', challenger_gbm: 'Gradient boosting (challenger)', baseline_rating_rule: 'Rating rule (baseline)' }

export default function ModelPage() {
  const m = useApi<any>('/ops/model')
  if (m.error) return <ErrorBlock message={m.error.message} onRetry={m.reload} />
  if (!m.data) return <LoadingBlock rows={4} />
  const d = m.data
  const lr = d.metrics.production_lr
  const coefs = Object.entries(d.coefficients as Record<string, number>).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  const maxC = Math.max(...coefs.map(([, v]) => Math.abs(v)))

  return (
    <>
      <PageHead title='Menu model card' sub='Predicts whether a student would skip a mess meal, from the menu, hostel dish ratings and the student’s dislikes. Meal Leave suggests meals at or above the threshold.' />
      <SimNote>{d.data}</SimNote>
      <div className='mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <Stat label='ROC AUC (held-out students)' value={lr.roc_auc.toFixed(3)} hint={`baseline rule ${d.metrics.baseline_rating_rule.roc_auc.toFixed(3)}`} />
        <Stat label={`Precision at ${d.threshold}`} value={`${Math.round(lr.precision_at_threshold * 100)}%`} hint='of flagged meals are really skipped' />
        <Stat label={`Recall at ${d.threshold}`} value={`${Math.round(lr.recall_at_threshold * 100)}%`} hint='of skipped meals get flagged' />
        <Stat label='Brier score' value={lr.brier.toFixed(3)} hint={`base skip rate ${Math.round(d.base_rate * 100)}%`} />
      </div>

      <div className='mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2'>
        <Card title='Models compared' sub={d.split}>
          <div className='overflow-x-auto'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='text-muted-foreground border-b text-xs'>
                <th className='py-2 text-left'>Model</th>
                <th className='py-2 pl-2 text-right'>ROC AUC</th>
                <th className='py-2 pl-2 text-right'>PR AUC</th>
                <th className='py-2 pl-2 text-right'>Brier</th>
                <th className='py-2 pl-2 text-right'>Flag rate</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(d.metrics).map(([k, v]: [string, any]) => (
                <tr key={k} className='border-b last:border-0'>
                  <td className='py-2 font-semibold'>{MODELS[k] ?? k}</td>
                  <td className='tabular py-2 pl-2 text-right'>{v.roc_auc.toFixed(3)}</td>
                  <td className='tabular py-2 pl-2 text-right'>{v.pr_auc.toFixed(3)}</td>
                  <td className='tabular py-2 pl-2 text-right'>{v.brier.toFixed(3)}</td>
                  <td className='tabular py-2 pl-2 text-right'>{Math.round(v.flag_rate * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <p className='mt-3 text-sm'>
            <b>Decision:</b> {d.decision}
          </p>
          <p className='text-muted-foreground mt-1 text-xs'>
            {d.rows.toLocaleString('en-IN')} meal rows, {d.students_train} train and {d.students_test} test students, trained {d.trained_at.slice(0, 10)}
          </p>
        </Card>

        <Card title='Calibration' sub='Predicted vs observed skip rate in held-out students. Points on the diagonal mean the % shown to students is honest.'>
          <Calibration bins={d.calibration} />
        </Card>

        <Card title='What drives a flag' sub='Standardised coefficients. Orange raises the chance of skipping, blue lowers it.'>
          <ul className='space-y-2'>
            {coefs.map(([k, v]) => (
              <li key={k} className='grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_44px] sm:grid-cols-[180px_1fr_52px] items-center gap-3 text-sm'>
                <span className='truncate'>{NICE[k] ?? k}</span>
                <span className='relative h-3'>
                  <span className='bg-border absolute inset-y-0 left-1/2 w-px' />
                  <span
                    className='absolute inset-y-0 rounded-sm'
                    style={{
                      left: v >= 0 ? '50%' : `${50 - (Math.abs(v) / maxC) * 50}%`,
                      width: `${(Math.abs(v) / maxC) * 50}%`,
                      background: v >= 0 ? 'var(--chart-treated)' : 'var(--chart-compare)'
                    }}
                  />
                </span>
                <span className='tabular text-right text-xs'>{v > 0 ? '+' : ''}{v.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title='Monitoring once live'>
          <ul className='text-muted-foreground list-disc space-y-1 pl-5 text-sm'>
            {d.monitoring.map((x: string) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className='text-muted-foreground mt-3 text-xs'>
            Each flag shows its reasons to the student (from the same coefficients), and dish ratings are shrunk toward the hostel mean so a dish with two ratings can’t trigger a flag
            alone.
          </p>
        </Card>
      </div>
    </>
  )
}

function Calibration({ bins }: { bins: any[] }) {
  const S = 220
  const pad = 28
  const x = (v: number) => pad + v * (S - pad)
  const y = (v: number) => S - pad - v * (S - pad) + 6
  const maxN = Math.max(...bins.map(b => b.n))
  return (
    <div className='flex flex-wrap items-start gap-5'>
      <svg viewBox={`0 0 ${S + 10} ${S + 10}`} className='w-64 max-w-full shrink-0' role='img' aria-label='Calibration plot'>
        <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke='var(--muted-foreground)' strokeDasharray='4 4' />
        <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(0)} stroke='var(--border)' />
        <line x1={x(0)} y1={y(0)} x2={x(0)} y2={y(1)} stroke='var(--border)' />
        {[0, 0.5, 1].map(t => (
          <g key={t} fontSize={10} fill='var(--muted-foreground)'>
            <text x={x(t)} y={y(0) + 14} textAnchor='middle'>{t}</text>
            <text x={x(0) - 6} y={y(t) + 3} textAnchor='end'>{t}</text>
          </g>
        ))}
        {bins.map(b => (
          <circle key={b.bin} cx={x(b.predicted)} cy={y(b.observed)} r={4 + 5 * Math.sqrt(b.n / maxN)} fill='var(--chart-treated)' stroke='var(--card)' strokeWidth={2}>
            <title>{`${b.bin}: predicted ${b.predicted}, observed ${b.observed} (n=${b.n})`}</title>
          </circle>
        ))}
      </svg>
      <table className='text-xs'>
        <thead>
          <tr className='text-muted-foreground'>
            <th className='pr-3 text-left font-medium'>Bin</th>
            <th className='pr-3 text-right font-medium'>Pred.</th>
            <th className='text-right font-medium'>Obs.</th>
          </tr>
        </thead>
        <tbody>
          {bins.map(b => (
            <tr key={b.bin}>
              <td className='pr-3'>{b.bin}</td>
              <td className='tabular pr-3 text-right'>{b.predicted.toFixed(2)}</td>
              <td className='tabular text-right'>{b.observed.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
