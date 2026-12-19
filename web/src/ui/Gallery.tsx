/**
 * Every shared primitive in one page, for review and screenshots in both themes. Opened with ?gallery; built as
 * its own chunk, so the normal app never downloads it. Example values only: nothing here is shown as real data.
 */
import { useRef, useState } from 'react';
import { useTheme, type ThemeChoice } from '../lib/theme';
import { Button, IconButton } from './Button';
import { Chip } from './Chip';
import { Dialog } from './Dialog';
import { Checkbox, Input, Select, Toggle } from './Field';
import { IconCopy, IconExternal, IconInfo, IconStar } from './icons';
import { Menu } from './Menu';
import { EmptyState, ErrorState, Skeleton, SkipLink } from './States';
import { Table } from './Table';
import { Segmented, Tabs } from './Tabs';
import { useToast } from './Toast';
import { Tooltip } from './Tooltip';

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

export default function Gallery() {
  const { choice, setChoice } = useTheme();
  const toast = useToast();
  const [dialog, setDialog] = useState<null | 'dialog' | 'drawer' | 'sheet'>(null);
  const [tab, setTab] = useState<'new' | 'final' | 'grad'>('new');
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');
  const [on, setOn] = useState(true);
  const [checked, setChecked] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <SkipLink />
      <header className="border-b border-line bg-surface px-6 py-3">
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <span className="text-sm font-semibold">HypedCoin · UI primitives</span>
          <div className="ml-auto">
            <Segmented label="Theme" value={choice} onChange={(v) => setChoice(v as ThemeChoice)} options={[{ value: 'system', label: 'System' }, { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl space-y-4 px-6 py-6 focus:outline-none">
        <h1 className="text-xl font-semibold">Shared components</h1>
        <p className="text-sm text-muted">Example values only. Text, muted and subtle text: <span className="text-fg">primary</span> · <span className="text-muted">muted label</span> · <span className="text-subtle">subtle meta</span> · <span className="font-mono text-xs">5BpW…UWNwG</span> · <span className="num">$16,830.00</span></p>

        <div className="grid gap-4 md:grid-cols-2">
          <Block title="Buttons">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary">See Pro plans</Button>
              <Button>Clear filters</Button>
              <Button variant="ghost">Reset all</Button>
              <Button variant="danger">Log out</Button>
              <Button disabled>Disabled</Button>
              <Button size="sm">Small</Button>
            </div>
            <div className="flex items-center gap-1">
              <IconButton label="Add to watchlist"><IconStar /></IconButton>
              <IconButton label="Copy contract address"><IconCopy /></IconButton>
              <IconButton label="Open on pump.fun (new tab)" variant="secondary"><IconExternal /></IconButton>
            </div>
          </Block>

          <Block title="Chips: colour always with text and an icon">
            <div className="flex flex-wrap gap-2">
              <Chip tone="accent" icon={false}>Signal 80 · 2m ago</Chip>
              <Chip tone="neutral" icon={false}>Signal 60 · lapsed 2h ago</Chip>
              <Chip tone="danger">Red flags</Chip>
              <Chip tone="danger">Collapsed −86%</Chip>
              <Chip tone="warning">2 untested warnings</Chip>
              <Chip tone="warning">Data as of 3h ago</Chip>
              <Chip tone="success">Check passed</Chip>
              <Chip icon={false}>Safety 73 · No red flags</Chip>
              <Chip icon={false}>TG13 · 2 calls</Chip>
            </div>
          </Block>

          <Block title="Form controls (visible labels)">
            <Input ref={nameRef} label="Preset name" placeholder="e.g. Fresh signals" hint="Saved in this browser only." />
            <Input label="Min market cap (USD)" inputMode="numeric" defaultValue="abc" error="Enter a number, for example 5000." />
            <Select label="Sort by" options={[{ value: 'new', label: 'Newest' }, { value: 'mc', label: 'Market cap' }, { value: 'curve', label: 'Bonding curve' }]} />
            <Checkbox label="Hide coins with red flags" hint="Filters the list; it does not change any score." checked={checked} onChange={setChecked} />
            <Toggle label="Pause this column" hint="New coins wait until you resume." checked={on} onChange={setOn} />
          </Block>

          <Block title="Tabs, segmented, menu, tooltip">
            <Tabs label="Column" value={tab} onChange={setTab} tabs={[{ value: 'new', label: 'New', count: 157 }, { value: 'final', label: 'Final stretch', count: 4 }, { value: 'grad', label: 'Graduated', count: 29 }]} />
            <Segmented label="Density" value={density} onChange={setDensity} options={[{ value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }]} />
            <div className="flex items-center gap-3">
              <Menu label="Actions" align="left" button="Actions" items={[{ kind: 'action', label: 'Copy address', onSelect: () => toast.show('Address copied') }, { kind: 'separator' }, { kind: 'heading', label: 'Theme' }, { kind: 'radio', label: 'Dark', checked: true, onSelect: () => undefined }, { kind: 'radio', label: 'Light', checked: false, onSelect: () => undefined }]} />
              <Tooltip text="Signal 80: 30% doubled within 24 h in testing (first estimate, Study I days 5–8)">
                <button type="button" className="tap inline-flex h-8 items-center gap-1 rounded px-2 text-sm text-muted hover:text-fg"><IconInfo className="h-4 w-4" /> What does Signal 80 mean?</button>
              </Tooltip>
            </div>
          </Block>

          <Block title="Dialog, drawer, sheet, toast">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setDialog('dialog')}>Open dialog</Button>
              <Button onClick={() => setDialog('drawer')}>Open drawer</Button>
              <Button onClick={() => setDialog('sheet')}>Open sheet</Button>
              <Button onClick={() => toast.show('Added to watchlist')}>Show toast</Button>
            </div>
          </Block>

          <Block title="Loading, empty, error">
            <div className="space-y-2" role="status" aria-busy="true">
              <span className="sr-only">Loading coins</span>
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
            <EmptyState title="No coins match these filters" body="Try widening the market cap range." action={<Button size="sm">Clear filters</Button>} />
            <ErrorState title="Couldn't load the board" body="The server didn't answer. Your filters are kept." action={<Button size="sm">Retry</Button>} />
          </Block>
        </div>

        <Block title="Table">
          <Table
            caption="Example: safety checks"
            columns={[
              { key: 'check', header: 'Check', cell: (r: { check: string; result: string; pts: string }) => r.check },
              { key: 'result', header: 'Result', cell: (r) => (r.result === 'pass' ? <Chip tone="success">Passed</Chip> : r.result === 'fail' ? <Chip tone="danger">Failed</Chip> : <Chip tone="warning">Unknown</Chip>) },
              { key: 'pts', header: 'Points', cell: (r) => r.pts, numeric: true },
            ]}
            rows={[{ check: 'Mint authority', result: 'pass', pts: '25 / 25' }, { check: 'Top holders', result: 'unknown', pts: '8 / 25' }, { check: 'Creator history', result: 'fail', pts: '0 / 20' }]}
            rowKey={(r) => r.check}
          />
        </Block>
      </main>

      {dialog && (
        <Dialog
          variant={dialog}
          title={dialog === 'drawer' ? 'PROB · Probex' : dialog === 'sheet' ? 'Filters' : 'Save preset'}
          description={dialog === 'dialog' ? 'Saved in this browser only.' : undefined}
          onClose={() => setDialog(null)}
          footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button><Button variant="primary" onClick={() => setDialog(null)}>Save</Button></>}
        >
          <div className="space-y-3">
            <Input label="Preset name" placeholder="e.g. Fresh signals" />
            <p className="text-sm text-muted">Tab stays inside this panel; Escape or Close returns focus to the button that opened it.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}
