import { useEffect, useMemo, useRef, useState } from "react";
import { MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { descendantsOf, sortBranches } from "../lib/branches";
import { useStore } from "../lib/store";
import type { Branch } from "../lib/types";

export function BranchSection() {
	const branches = useStore((s) => s.branches);
	const bookmarks = useStore((s) => s.bookmarks);
	const active = useStore((s) => s.branch);
	const setBranch = useStore((s) => s.setBranch);
	const openBranch = useStore((s) => s.openBranch);
	const editBranch = useStore((s) => s.editBranch);
	const askDeleteBranch = useStore((s) => s.askDeleteBranch);

	const sorted = sortBranches(branches);
	const roots = sorted.filter((item) => !item.parentId);

	// a branch count includes its sub-branches, just like the branch view.
	const counts = useMemo(() => {
		const live = bookmarks.filter((item) => !item.archived);
		const map = new Map<string, number>();
		for (const branch of branches) {
			const scope = descendantsOf(branches, branch.id);
			map.set(
				branch.id,
				live.filter((item) => !!item.branchId && scope.has(item.branchId))
					.length,
			);
		}
		return map;
	}, [bookmarks, branches]);

	return (
		<div className="side-branch">
			<div className="side-head">
				<span className="side-label">Branches</span>
				<button
					className="side-head-add"
					data-tip="New branch"
					aria-label="New branch"
					onClick={() => openBranch(null)}
				>
					<Plus size={14} />
				</button>
			</div>

			<div className="side-branches">
				{roots.length === 0 ? (
					<p className="side-empty">No branches yet.</p>
				) : (
					roots.map((branch) => (
						<BranchNode
							key={branch.id}
							branch={branch}
							branches={sorted}
							counts={counts}
							active={active}
							onPick={setBranch}
							onAdd={openBranch}
							onEdit={editBranch}
							onDelete={askDeleteBranch}
						/>
					))
				)}
			</div>
		</div>
	);
}

type NodeProps = {
	branch: Branch;
	branches: Branch[];
	counts: Map<string, number>;
	active: string | null;
	onPick: (id: string | null) => void;
	onAdd: (parentId: string | null) => void;
	onEdit: (id: string) => void;
	onDelete: (id: string) => void;
};

function BranchNode({
	branch,
	branches,
	counts,
	active,
	onPick,
	onAdd,
	onEdit,
	onDelete,
}: NodeProps) {
	const children = branches.filter((item) => item.parentId === branch.id);
	const selected = active === branch.id;
	const count = counts.get(branch.id) ?? 0;
	const countLabel = `${count} ${count === 1 ? "commit" : "commits"}`;
	const tip = branch.description
		? `${countLabel} · ${branch.description}`
		: countLabel;
	const [acts, setActs] = useState(false);
	const [above, setAbove] = useState(false);
	const rowRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!selected) setActs(false);
	}, [selected]);

	useEffect(() => {
		if (!acts) return;
		const close = (event: PointerEvent) => {
			if (!rowRef.current?.contains(event.target as Node)) setActs(false);
		};
		document.addEventListener("pointerdown", close);
		return () => document.removeEventListener("pointerdown", close);
	}, [acts]);

	return (
		<div className="branch-node">
			<div
				ref={rowRef}
				className={`branch-row${selected ? " act" : ""}${acts ? " show-acts" : ""}${
					above ? " above" : ""
				}`}
				onClick={(event) => {
					if ((event.target as HTMLElement).closest(".branch-act"))
						setActs(false);
				}}
			>
				<button
					className="branch-pick"
					data-tip={tip}
					aria-current={selected ? "true" : undefined}
					onClick={() => onPick(selected ? null : branch.id)}
				>
					<span className="branch-hash">#</span>
					<span className="branch-name">{branch.name}</span>
				</button>
				<div className="branch-acts">
					<button
						className="branch-act"
						data-tip={`New sub-branch in ${branch.name}`}
						aria-label={`New sub-branch in ${branch.name}`}
						onClick={() => onAdd(branch.id)}
					>
						<Plus size={12} />
						<span className="branch-label">New sub-branch</span>
					</button>
					<button
						className="branch-act"
						data-tip={`Edit ${branch.name}`}
						aria-label={`Edit ${branch.name}`}
						onClick={() => onEdit(branch.id)}
					>
						<Pencil size={11} />
						<span className="branch-label">Edit branch</span>
					</button>
					<button
						className="branch-act danger"
						data-tip={`Delete ${branch.name}`}
						aria-label={`Delete ${branch.name}`}
						onClick={() => onDelete(branch.id)}
					>
						<Trash2 size={11} />
						<span className="branch-label">Delete branch</span>
					</button>
				</div>
				<button
					className="branch-more"
					data-tip={`Actions for ${branch.name}`}
					aria-label={`Actions for ${branch.name}`}
					aria-expanded={acts}
					onClick={() => {
						if (acts) {
							setActs(false);
							return;
						}
						const box = rowRef.current?.getBoundingClientRect();
						const list = rowRef.current
							?.closest(".side-branches")
							?.getBoundingClientRect();
						if (box && list) {
							const below = list.bottom - box.bottom;
							const above = box.top - list.top;
							setAbove(below < 126 && above > below);
						} else {
							setAbove(false);
						}
						setActs(true);
					}}
				>
					<MoreVertical size={13} />
				</button>
			</div>

			{children.length > 0 && (
				<div className="branch-kids">
					{children.map((child) => (
						<BranchNode
							key={child.id}
							branch={child}
							branches={branches}
							counts={counts}
							active={active}
							onPick={onPick}
							onAdd={onAdd}
							onEdit={onEdit}
							onDelete={onDelete}
						/>
					))}
				</div>
			)}
		</div>
	);
}
