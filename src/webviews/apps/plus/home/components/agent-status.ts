import { css, html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import type { AgentSessionStatus } from '../../../../../agents/provider.js';
import { createCommandLink } from '../../../../../system/commands.js';
import type { AgentSessionState } from '../../../../home/protocol.js';
import '../../../shared/components/code-icon.js';

const statusDisplay: Record<AgentSessionStatus, { icon: string; label: string; spin?: boolean }> = {
	thinking: { icon: 'loading', label: 'thinking', spin: true },
	tool_use: { icon: 'terminal', label: 'running' },
	responding: { icon: 'comment', label: 'responding' },
	waiting: { icon: 'clock', label: 'waiting for input' },
	idle: { icon: 'circle-outline', label: 'idle' },
	compacting: { icon: 'loading', label: 'compacting context', spin: true },
	permission_requested: { icon: 'shield', label: 'awaiting approval' },
};

@customElement('gl-agent-status')
export class GlAgentStatus extends LitElement {
	static override styles = [
		css`
			:host {
				display: block;
			}

			.header {
				display: flex;
				align-items: center;
				gap: 0.6rem;
				margin-block: 0;
				color: var(--vscode-descriptionForeground);
				font-size: 0.9em;
				text-transform: uppercase;
			}

			.header__label {
				margin-inline-start: 0.6rem;
			}

			.group {
				margin-block-start: 0.4rem;
			}

			.group__label {
				margin-block: 0;
				font-size: 0.9em;
				font-weight: 600;
				color: var(--vscode-descriptionForeground);
			}

			.sessions {
				display: flex;
				flex-direction: column;
				gap: 0.2rem;
				margin-block-start: 0.2rem;
			}

			.status {
				display: flex;
				align-items: center;
				gap: 0.6rem;
				margin-block: 0;
				color: var(--vscode-foreground);
				text-decoration: none;
			}

			.status:hover {
				color: var(--vscode-textLink-activeForeground);
			}

			.status--warning {
				color: var(--vscode-editorWarning-foreground);
			}

			.icon {
				flex: none;
			}

			.label {
				flex: 1;
				min-width: 0;
				white-space: nowrap;
				overflow: hidden;
				text-overflow: ellipsis;
			}

			.subagents {
				flex: none;
				color: var(--vscode-descriptionForeground);
			}

			.context {
				flex: none;
				color: var(--vscode-descriptionForeground);
				font-size: 0.9em;
				white-space: nowrap;
				overflow: hidden;
				text-overflow: ellipsis;
			}
		`,
	];

	@property({ type: Array })
	sessions: AgentSessionState[] = [];

	override render(): unknown {
		if (this.sessions.length === 0) return nothing;

		const localSessions = this.sessions.filter(s => s.isLocal);
		const remoteSessions = this.sessions.filter(s => !s.isLocal);

		// Group remote sessions by workspace path basename
		const remoteGroups = new Map<string, AgentSessionState[]>();
		for (const session of remoteSessions) {
			const label = session.workspacePath != null ? getBasename(session.workspacePath) : 'Unknown workspace';
			let group = remoteGroups.get(label);
			if (group == null) {
				group = [];
				remoteGroups.set(label, group);
			}
			group.push(session);
		}

		const needsGroupLabels = localSessions.length > 0 && remoteGroups.size > 0;

		return html`
			<p class="header"><code-icon icon="hubot"></code-icon><span class="header__label">AI AGENTS</span></p>
			${localSessions.length > 0
				? html`<div class="group">
						${needsGroupLabels ? html`<p class="group__label">This workspace</p>` : nothing}
						<div class="sessions">${localSessions.map(s => this.renderSession(s))}</div>
					</div>`
				: nothing}
			${Array.from(
				remoteGroups,
				([label, sessions]) => html`
					<div class="group">
						<p class="group__label">${label}</p>
						<div class="sessions">${sessions.map(s => this.renderSession(s))}</div>
					</div>
				`,
			)}
		`;
	}

	private getSessionContext(session: AgentSessionState): string | undefined {
		const parts: string[] = [];
		if (session.branch != null) {
			parts.push(session.branch);
		}
		if (session.worktreeName != null) {
			parts.push(`worktree: ${session.worktreeName}`);
		}
		return parts.length > 0 ? parts.join(' · ') : undefined;
	}

	private renderSession(session: AgentSessionState): unknown {
		const display = statusDisplay[session.status];
		const isWarning = session.status === 'permission_requested';
		const commandName = isWarning ? 'gitlens.agents.showPermission' : 'gitlens.agents.openSession';
		// Pre-stringify so the string gets JSON-quoted in the command URI (bare strings fail JSON.parse)
		const href = createCommandLink(commandName, JSON.stringify(session.id));

		const label =
			session.status === 'tool_use'
				? `${session.name} ${display.label} ${session.statusDetail ?? 'tool'}`
				: session.status === 'idle'
					? session.name
					: `${session.name} ${display.label}`;

		const context = this.getSessionContext(session);

		return html`
			<a class="status ${isWarning ? 'status--warning' : ''}" href=${href}>
				<code-icon
					class="icon"
					icon="${display.icon}"
					modifier=${ifDefined(display.spin ? 'spin' : undefined)}
				></code-icon>
				<span class="label">${label}</span>
				${context != null ? html`<span class="context">${context}</span>` : nothing}
				${session.subagentCount > 0
					? html`<span class="subagents">
							<code-icon icon="organization"></code-icon>
							${session.subagentCount}
						</span>`
					: nothing}
			</a>
		`;
	}
}

function getBasename(path: string): string {
	const sep = path.includes('\\') ? '\\' : '/';
	const parts = path.split(sep);
	return parts.at(-1) || path;
}
