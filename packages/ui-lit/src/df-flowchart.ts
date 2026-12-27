import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement} from 'lit/decorators.js';
import {flowchartState, generateFlowchart, intentState} from '@df/state';
import './material-design-init.js';
import {toMermaid} from './flowchart-mermaid.js';

let drawings = 0;

/** The flow chart drawn from the active intents. Loading it is left to the app. */
@customElement('df-flowchart')
export class DfFlowchart extends SignalWatcher(LitElement) {
  private drawn = '';

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 14px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    h2 { margin: 0; font-size: 1.15rem; color: var(--md-sys-color-primary, #174c3d); }
    h3 { margin: 0 0 6px; font-size: 0.75rem; text-transform: uppercase; color: #9d442f; }
    p { margin: 0; font-size: 0.85rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    .error, .stale {
      padding: 10px 12px; font-size: 0.9rem; background: #f8e9e5;
      border-left: 3px solid var(--md-sys-color-error, #812f22); color: var(--md-sys-color-error, #812f22);
    }
    .uncharted, .drawing {
      padding: 12px 14px; border-radius: 10px; background: var(--md-sys-color-surface, #fff);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    ul { margin: 0; padding-left: 18px; font-size: 0.85rem; display: grid; gap: 4px; }
    .drawing { overflow: auto; }
    .drawing svg { display: block; margin: 0 auto; }
  `;

  override render() {
    const {chart, loading, generating, error} = flowchartState.get();
    const version = intentState.get().version;
    const stale = chart && version !== null && chart.intentVersion !== version;
    return html`<section class="card">
      <div class="header">
        <div>
          <h2>Flow chart</h2>
          <p>${chart
            ? `Drawn from intents version ${chart.intentVersion}, ${new Date(chart.generatedAt).toLocaleString()}.`
            : loading ? 'Loading…' : 'Nothing drawn yet.'}</p>
        </div>
        <md-filled-button ?disabled=${generating || loading} @click=${() => generateFlowchart()}>
          ${generating ? 'Drawing…' : chart ? 'Draw again' : 'Draw flow chart'}
        </md-filled-button>
      </div>
      ${generating ? html`<p role="status">This can take a minute or two.</p>` : nothing}
      ${error ? html`<p class="error" role="alert">${error}</p>` : nothing}
      ${stale ? html`<p class="stale">The intents have changed since this was drawn.</p>` : nothing}
      ${chart?.uncharted.length
        ? html`<div class="uncharted">
            <h3>Applies throughout, not shown as a step</h3>
            <ul>${chart.uncharted.map((intent) => html`<li>${intent.statement}</li>`)}</ul>
          </div>`
        : nothing}
      <div class="drawing" ?hidden=${!chart}></div>
    </section>`;
  }

  override updated(): void {
    const {chart} = flowchartState.get();
    const source = chart ? toMermaid(chart) : '';
    if (source === this.drawn) return;
    this.drawn = source;
    void this.draw(source);
  }

  private async draw(source: string): Promise<void> {
    const target = this.renderRoot.querySelector('.drawing')!;
    if (!source) return void (target.innerHTML = '');
    try {
      // Mermaid is large, so it is fetched only when there is a chart to draw.
      const {default: mermaid} = await import('mermaid');
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'neutral',
        flowchart: {useMaxWidth: false},
      });
      const {svg} = await mermaid.render(`df-flowchart-${++drawings}`, source);
      if (source === this.drawn) target.innerHTML = svg;
    } catch (error) {
      console.error('The flow chart could not be drawn', error);
      target.textContent = 'This chart could not be drawn. Try drawing it again.';
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-flowchart': DfFlowchart;
  }
}
