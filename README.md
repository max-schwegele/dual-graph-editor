# Dual Graph Editor

A visual editor for dual graphs of stable curves in TikZ: vertices, edges, loops and legs with LaTeX labels.

I built it to get the LaTeX code for dual graphs of (marked) stable curves, as they appear in the study of moduli spaces of curves: a vertex is a component with its genus inside, an edge is a node, and a leg is a marked point. It works for any other small graph as well.

![The editor with the gallery below open](img/screenshot.png)

It is the sister project of the [Hobby Curve Editor](https://github.com/max-schwegele/hobby-editor), which draws the curves themselves, and like it is inspired by the [tikzcd-editor](https://github.com/yishn/tikzcd-editor). Built with plain HTML, CSS, and JavaScript – no build tools required.

**[Try it out here](https://max-schwegele.github.io/dual-graph-editor/)**

## Gallery

The dual graphs of the made-up curves in the [gallery of the Hobby Curve Editor](https://github.com/max-schwegele/hobby-editor#gallery). The pictures are the LaTeX output; click one to open it in the editor.

<!-- gallery:start (written by tools/examples.js) -->
<table>
<tr>
<td width="50%" valign="top"><p align="center"><a href="https://max-schwegele.github.io/dual-graph-editor/#p=hY_NCsIwEAbf5dNjKo0_IHuz4BN4lCJpu5RCjKVNQ6X03SVNUE96ySEzmd1M0KDrBKPuDEJvVaE5KYfOMQQcd7YpuV-UpgLhDIERlAo8l9PyaEGQmEU0TsFI5OYQpDfJAvmAXICrOuZVrBdLwz_6vsngbc11kF0cpEytGSSPqYcGJAXKx2AsaCvQW25Be89UwRqEdXtbrSHQmIrHi1WdBUk_y8X9YvBHLvnX282537XxP3wB"><img src="img/gallery/stable-curve.png" width="299" alt="A stable curve of genus 1 with four marked points"></a></p><b>A stable curve of genus 1 with four marked points</b><br>The genus inside the vertices; the marked points as fans of legs with the numbered label <code>$p_#$</code>.<br><a href="https://max-schwegele.github.io/dual-graph-editor/#p=hY_NCsIwEAbf5dNjKo0_IHuz4BN4lCJpu5RCjKVNQ6X03SVNUE96ySEzmd1M0KDrBKPuDEJvVaE5KYfOMQQcd7YpuV-UpgLhDIERlAo8l9PyaEGQmEU0TsFI5OYQpDfJAvmAXICrOuZVrBdLwz_6vsngbc11kF0cpEytGSSPqYcGJAXKx2AsaCvQW25Be89UwRqEdXtbrSHQmIrHi1WdBUk_y8X9YvBHLvnX282537XxP3wB">Open in the editor</a></td>
<td width="50%" valign="top"><p align="center"><a href="https://max-schwegele.github.io/dual-graph-editor/#p=TY67CsMwDEX_5eJRgTgli7Z-Q8eSwQ8RDKrTRxJaQv69OPXQSQide3Q3KPi6IbubgJGn6LQJi08BhFWecwryOogUwTiD8Aa3hA-43QeCxLECrt59nSmDu64nTMsMtqeeoM6LgmEeBnW7pCjgxhaXyvhTrVXh8qhyvFPJYPtnuBvsQwmlUuQL"><img src="img/gallery/nodal-cubic.png" width="160" alt="A nodal cubic with a marked point"></a></p><b>A nodal cubic with a marked point</b><br>The node is a loop at the vertex, with a label; the marked point is a leg.<br><a href="https://max-schwegele.github.io/dual-graph-editor/#p=TY67CsMwDEX_5eJRgTgli7Z-Q8eSwQ8RDKrTRxJaQv69OPXQSQide3Q3KPi6IbubgJGn6LQJi08BhFWecwryOogUwTiD8Aa3hA-43QeCxLECrt59nSmDu64nTMsMtqeeoM6LgmEeBnW7pCjgxhaXyvhTrVXh8qhyvFPJYPtnuBvsQwmlUuQL">Open in the editor</a></td>
</tr>
<tr>
<td width="50%" valign="top"><p align="center"><a href="https://max-schwegele.github.io/dual-graph-editor/#p=nVPBbsIwFPuVyesxVGlBbHs3KH_AcaApbSMUKU0rmqIyxL9PSbMCYofB1c-x_RLnBA36PMGISoJQ1FUOBi1yqdfq20FtJbQGw0HurSpk6-mqBGENhh7EGY6gJH5nsLK3IKQ4s8BZDJzJNJ57Gh8nyzDxB28m2bXuBV4N8EVpyyDLXUgkQqDcm7pD18jyDsnukBWcopa7QfAQ0guz0xKUvnE3NCAefzAUdWcsKGVorWxAcx5uDYSo-Tol7PUcgUGZUvZrK_YWlATKYlR0EQ7hLp7zSR_yyZ72mT7ks3rax_zPZ-v0TW2FVbUZ3sseG1dXX0FflLFYYy-jzaYoa9tGtxU3ndYueVDI96KQToKDZvGU4ch9TecMfQKaDFjyi43pTfRihdKt271qtLJdKUGzv37Tees2UK7EPw"><img src="img/gallery/comb.png" width="416" alt="A genus 2 curve with n rational tails"></a></p><b>A genus 2 curve with <i>n</i> rational tails</b><br>One tail drawn and copied with Duplicate and Move; a brace with a label and free text <code>$\cdots$</code>.<br><a href="https://max-schwegele.github.io/dual-graph-editor/#p=nVPBbsIwFPuVyesxVGlBbHs3KH_AcaApbSMUKU0rmqIyxL9PSbMCYofB1c-x_RLnBA36PMGISoJQ1FUOBi1yqdfq20FtJbQGw0HurSpk6-mqBGENhh7EGY6gJH5nsLK3IKQ4s8BZDJzJNJ57Gh8nyzDxB28m2bXuBV4N8EVpyyDLXUgkQqDcm7pD18jyDsnukBWcopa7QfAQ0guz0xKUvnE3NCAefzAUdWcsKGVorWxAcx5uDYSo-Tol7PUcgUGZUvZrK_YWlATKYlR0EQ7hLp7zSR_yyZ72mT7ks3rax_zPZ-v0TW2FVbUZ3sseG1dXX0FflLFYYy-jzaYoa9tGtxU3ndYueVDI96KQToKDZvGU4ch9TecMfQKaDFjyi43pTfRihdKt271qtLJdKUGzv37Tees2UK7EPw">Open in the editor</a></td>
<td width="50%" valign="top"><p align="center"><a href="https://max-schwegele.github.io/dual-graph-editor/#p=jY_BCsIwEET_ZcgxhaZeZG_6Cx6lyNYsJRBD1VJaSv9d0q4g4sFTyGTezGRGBJ1nJL4JCA0nTgyLQR59uMpzfQwehAMsRlBpMYHKxap83ORK5dpCfKscK9aor5-6tUSSz2o-aFdaRG4kgmDuF2eQo_8hiy-0MtD7KXgBFS6vidJuYwaN5NRGAbl9piWB3EdK9x4waLG6f3srg6XOJSF__QU"><img src="img/gallery/banana.png" width="261" alt="Two rational curves meeting in two nodes"></a></p><b>Two rational curves meeting in two nodes</b><br>A second edge between the same two vertices: the parallel edges fan out by themselves.<br><a href="https://max-schwegele.github.io/dual-graph-editor/#p=jY_BCsIwEET_ZcgxhaZeZG_6Cx6lyNYsJRBD1VJaSv9d0q4g4sFTyGTezGRGBJ1nJL4JCA0nTgyLQR59uMpzfQwehAMsRlBpMYHKxap83ORK5dpCfKscK9aor5-6tUSSz2o-aFdaRG4kgmDuF2eQo_8hiy-0MtD7KXgBFS6vidJuYwaN5NRGAbl9piWB3EdK9x4waLG6f3srg6XOJSF__QU">Open in the editor</a></td>
</tr>
<tr>
<td colspan="2" valign="top"><p align="center"><a href="https://max-schwegele.github.io/dual-graph-editor/#p=dY87DsIwEESvgkYpLRR-jTvgCJQkhUNWxtJig1k-AeXuKE4QEohmqzdvZp9g6O0T3hwIGjVZ8hSNuOChcKUobkfnhLgaGkso3KFzhSZdobtAY4pWDcSqJ2ZfxORDrHtiPl78MqUC1XZoNIOuGkJsKmJoZKcskUy2A0sF432QtLpPSnPs3kneVDb5KcuKgoO30dm9mBjDLXs3bNyDoP2FuZv8XzWef2QyKgoJo_xLgvPBMKMtu7kOOm9f"><img src="img/gallery/degeneration.png" width="253" alt="A genus 2 curve degenerating to two elliptic curves"></a></p><b>A genus 2 curve degenerating to two elliptic curves</b><br>Free text between two graphs, and a label on the edge.<br><a href="https://max-schwegele.github.io/dual-graph-editor/#p=dY87DsIwEESvgkYpLRR-jTvgCJQkhUNWxtJig1k-AeXuKE4QEohmqzdvZp9g6O0T3hwIGjVZ8hSNuOChcKUobkfnhLgaGkso3KFzhSZdobtAY4pWDcSqJ2ZfxORDrHtiPl78MqUC1XZoNIOuGkJsKmJoZKcskUy2A0sF432QtLpPSnPs3kneVDb5KcuKgoO30dm9mBjDLXs3bNyDoP2FuZv8XzWef2QyKgoJo_xLgvPBMKMtu7kOOm9f">Open in the editor</a></td>
</tr>
</table>

All five graphs as one library: [open in the editor](https://max-schwegele.github.io/dual-graph-editor/#p=nVXbjqJAEP0VU8NjQ7io6_abl_kCHxczaaDDkrSNA42ja_z3TUHLfbzMi8Sq6lNVh9OHCwigfy4g2Z4DhVyxQHAzLLIjBwJHnqkk5HlZkkRA4R0InIDaBM7lr-InBRQcuBJdsawqTMeaVUV1ZlVlmsSOAI9iDc80elBi4KF2ZAVYLXhcFR91IyZjwYE6CxuTEqhDIEwLqYC6BHLFD0CnmGMBF0DBOHy8GUAgkRE_bRXLFFAHex31fBrwDpz5CM-77hBRMyrTiAkzLIIkHCV02SF0SMmypgS7AHXdGYG0wLm9WWuQTxyj_LdNIo783yOstV-zigGdycN0HzSY_0p57JkQo2ts22s41qJWhjtUhmfNx5Vhlgc7mXWXnlt4U4UbpAFv24GUto2UepH1ILK5Kzf3140_2_o9VMi8K5CLQ96uA9HpkmWNOKLCF_u4L_VZ_7iP91KfzY_7yOf67BBfpoqpJJXV-1LnA8q1lKD2nEXPsQzfD6NU5UZX4rIQAifXCEHGQjTCkw10ankEznYp0zmBk4NeUMacW6yeXhoTxRKR4-77g0hUgXdyOnabOncuYJJJ9oxR9K6O-8g_sO62FJcRRvFBvTbpnx-OUd-FRyfN3lH3JQfqWHbrresBvvfjVq3bc6yIx1zyrBTCExyOeZSm0_v--6YdaXr7irVrBuyvaofpWnWLmefk229m-L5IZZwl8V_Fsiz9uq_jEShr2oCpie-rdGIbo35_3eG4CcrrPw) or [examples/gallery.tex](examples/gallery.tex), to use as <code>\DualGraph{comb}</code> and so on.
<!-- gallery:end -->

## Features

* **Visual Editor:** Draw graphs graphically instead of guessing coordinates and angles in LaTeX.
* **Vertices:** Circles, rectangles, small dots or text only, with LaTeX inside (e.g. the genus) and a name label next to them.
* **Edges:** Straight or bent (`bend left=30`). Parallel edges between the same two vertices fan out automatically. Each edge can carry a label, e.g. the name of a node.
* **Loops:** With a direction, an opening angle and a size.
* **Legs:** Half-edges for marked points, as single legs or as fans with numbered labels (`$p_{i,#}$` gives p<sub>i,0</sub>, p<sub>i,1</sub>, ...).
* **The preview is what LaTeX prints:** The size of vertices, the course of bends and loops and the position of every label follow TikZ's own rules. `tools/verify.mjs` compares them with pdfTeX (largest deviation 0.07pt). Text is typeset by MathJax with TeX's layout and the Computer Modern fonts; without an internet connection a simpler preview is used.
* **Short, readable code:** Pictures are written with a few helper commands (`\nd`, `\ed`, `\edb`, `\lp`, `\lg`, `\lgl`, `\lb`) in the style of the dual graphs of the Stable Curves Visualizer, so existing pictures made of `\nd`, `\ed`, `\edb` and `\lp` can be imported and stay as they are.
* **Graph Library:** Edit many graphs at once (see left sidebar) and export them in one tex file to use via `\DualGraph{GraphName}` everywhere in your LaTeX document.
* **Permalinks:** Generate a compressed, URL-safe link to share your library.
* **Grid & Snapping:** Vertices snap to a grid; bends, loops and legs snap to round angles.
* **Bounding Box:** TikZ's own tight box (default), an explicit Auto-Box, a Max-Box that gives every picture of the library the same size, or a manual box.
* **Free text and braces:** Place text such as `$\cdots$` anywhere and draw labelled braces to indicate how many objects a figure stands for. Braces are exported as plain paths with exactly the shape of TikZ's `brace` decoration, so no extra TikZ library is needed.
* **Select, copy, mirror, rotate, align, move:** Select vertices (with their edges, loops and legs) and duplicate, mirror, rotate, align or space them evenly, or copy them into another tab.
* **Styles:** Per picture: scale, line width, size of vertices, dots and loops, font sizes. Per element: a *TikZ* field for extra options such as `dashed`, `red` or `fill=gray!20`, previewed on the canvas.
* **Autosave:** The library is saved in your browser while you work, so a reload or crash loses nothing. Each window keeps its own save, and the Recover button (↺) in the library brings back earlier ones. Export your library for a real backup, since clearing browser data removes autosaves.
* **Phones and tablets:** Shared links open for viewing, two fingers pan and zoom in every tool, and everything can be edited by touch. A long press removes what is under the finger.

### Screenshots

<table>
<tr>
<td width="50%" valign="top"><img src="img/features/legs.png" alt="A selected fan of legs with its toolbar"><br><b>Legs.</b> A fan of two legs with the numbered label <code>$p_#$</code>, selected with the Leg tool.</td>
<td width="50%" valign="top"><img src="img/features/edges.png" alt="A selected edge with its toolbar"><br><b>Edges.</b> Parallel edges fan out by themselves; each one can be bent further and carry a label.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="img/features/select.png" alt="Three selected vertices with the selection toolbar"><br><b>Select.</b> Duplicate, align, space evenly, mirror, rotate and move vertices with everything attached to them.</td>
<td width="50%" valign="top"><img src="img/features/phone.png" alt="The editor on a phone" width="45%"><br><b>Phones and tablets.</b> Shared links open for viewing, and everything can be edited by touch.</td>
</tr>
</table>

## Usage

1. **Vertices:** The Vertex tool (circle icon) is active when the page opens: click on the canvas to add a vertex, drag a vertex to move it. Vertices snap to a half grid; hold `Ctrl` to place or drag freely. With a vertex selected, type digits to set its text (the genus), or double-click it to edit the text. Shape, size, font and extra TikZ options are in the toolbar. The Hand tool only moves the view.
2. **Edges:** With the Edge tool, drag from one vertex to another. Doing this again for the same two vertices adds a parallel edge and spreads the edges (two edges bend by ±30°, three by 30°, 0°, −30°, ...). Release on free space to get a new vertex with an edge to it. Drag an edge to bend it (in steps of 5°; hold `Ctrl` for any angle), or set *Bend* and *Looseness* in the toolbar; *Flip* bends it to the other side.
3. **Loops:** With the Edge tool, click a vertex (or use *+ Loop* in the vertex toolbar). The loop appears in the widest free gap. Drag it to turn it, and set *Direction*, *Opening* and *Size* in the toolbar.
4. **Legs:** With the Leg tool, drag out of a vertex, or click the vertex (or use *+ Leg*). Drag the end of a leg to change its direction and length. *Count* > 1 turns it into a fan of evenly spaced legs, *Step* is the angle between neighbours. Every `#` in the label is replaced by a running number starting at *Start at*, e.g. `$p_{i,#}$` from 0 (numbers with several digits are braced automatically; write `\#` for a literal `#`). *ends only* names just the first and the last leg.
5. **Labels:** Vertices, edges and legs each have a label row in their toolbar: LaTeX text, direction (∠), extra distance, font size and extra TikZ options. Labels can be dragged: around a vertex, along an edge and to its other side, around the end of a leg. Set *Document font* in the settings (⚙) to the font size of your paper (10pt, 11pt or 12pt), since `\small`, `\scriptsize`, ... depend on it.
6. **Select:** Pick the Select tool (dashed box with arrow). Drag a box around vertices, or click them; hold `Ctrl` to add or remove. Drag a selected vertex to move the whole selection in grid steps, or use the arrow keys. The toolbar can *Duplicate* (`Ctrl+D`), *Copy* / *Paste* (`Ctrl+C` / `Ctrl+V`, also into another tab), *Align* on a horizontal or vertical line, *Space* evenly, *Mirror* at a horizontal line y = … or a vertical line x = … (empty = the middle of the selection), *Rotate* by an angle, *Move* by an exact (dx, dy), and *Delete* (`Del`). Bends, loops, legs and labels are mirrored and rotated along.
7. **Text and braces:** With the Text tool (T), click to place a text; type LaTeX in the toolbar. With the Brace tool, drag from one end to the other. The brace points to the left of the drag direction, *Flip* turns it around, and *Height* sets its amplitude in pt.
8. **Delete:** `Alt`-click or `Del` removes a vertex (with its edges and legs), an edge, a leg or a text. `Alt`-click on a label removes just the label.
9. **Export:** Click the Code `{ }` button to view the TikZ code of the current picture (with the helper commands it needs), or use the Library sidebar to export a `.tex` library. Your document needs `\usepackage{tikz}` and `\usetikzlibrary{bbox}`.
10. **Import:** The ⬆ button of the library reads a `.tex` library (every `\csname graph:NAME\endcsname`), and *Import* in the code window replaces the current picture by the code in it. Lines the editor cannot read are listed before anything is replaced.
11. **Keyboard:** `H` Hand, `V` Vertex, `E` Edge, `L` Leg, `S` Select, `T` Text, `B` Brace, `G` grid snap on or off, `F` center the view, `Ctrl+Z` undo, `Ctrl+Y` or `Ctrl+Shift+Z` redo, `Esc` deselect. On a Mac, use `Cmd` for `Ctrl` and `Option` for `Alt`.

## The exported code

```latex
\expandafter\newcommand\csname graph:0n=0e\endcsname[1][]{%
\begin{tikzpicture}[scale=0.8, bezier bounding box, #1]
    \nd{A}{-1,0}{0}
    \nd{B}{0.5,0}{0}
    \nd{C}{2,0}{1}
    \edb{A}{B}{left=30}
    \edb{A}{B}{right=30}
    \lp{A}{225}{135}
    \ed{B}{C}
\end{tikzpicture}%
}
```

| Command | Meaning |
| --- | --- |
| `\nd[options]{A}{x,y}{text}` | vertex `A` |
| `\ed[options]{A}{B}` | straight edge |
| `\edb[options]{A}{B}{left=30}` | bent edge (`right=30`, `left=90, looseness=2`, ...) |
| `\lp[options]{A}{in}{out}` | loop |
| `\lg[options]{A}{angle}{length}` | leg |
| `\lgl[options]{A}{angle}{length}{[label options]angle:{text}}` | leg with a label at its end |
| `\lb[options]{x,y}{angle}{text}` | label next to a point (labels of edges) |

All options are optional. The look comes from the TikZ styles `graph vertex`, `graph line`, `graph loop`, `graph label`, ...; a picture that differs from the defaults says so in its own options. An exported library starts with these commands and styles, and with the wrapper `\DualGraph{0n=0e}` (or `\DualGraph[scale=0.6]{0n=0e}`).

## More examples

The dual graphs of all stable curves of genus 2 and 3, typeset exactly like the ones of the [Stable Curves Visualizer](https://github.com/max-schwegele/stable-curves-visualizer):

![The library of the 42 dual graphs of genus 3, with one graph open](img/features/library.png)

- **Stable curves of genus 2** (7 dual graphs) — [Open in Editor](https://max-schwegele.github.io/dual-graph-editor/#p=tVLBCsIwFPuXnF-h3dylN_cbsoO6xxi4KlpFGft3aZ0ytZsV9NKWkCZ5TVtsoBctzLJhaCQgnHhv6zUfPF6X0JiDcIaWhItfLZ-tJ3cFgcvKcwvChit_6ughqMw3iupJscWyp6783oUtpInxmBIm1AY6STLC9mihVZo5_RBpdueIWTaWRwghpxIJ1UeiHs9vuPqU1PHsZedMVmxKh7pNp_I1bo53JHxXpHJkDuaYIYbdheeJajcfa7f5UYpJ6_6t8sFbRZbdNH9qeuwDBn9pdPCCUDvjKw) | [.tex source](examples/stable_genus2_graphs.tex)
- **Stable curves of genus 3** (42 dual graphs) — [Open in Editor](https://max-schwegele.github.io/dual-graph-editor/#p=1VlNj9owEP0vc7Yj2wFaInGA0EOvPfRAxWG3a62QiKkKrXaF-O9V0iSFJONM4nz1sqzCiz3v-c3YHq5whODbFcxTpCEAHxj81j8vh-_6nDw_vEAAa2DwBoFg8J78vei3SwK-7Rnol9cEu2dw1K_JfzeWD6hMkxHVw4hXeEqhz8nnrXoKaRrNIa1zMDgYCJSaMzj9ukAg_Xk8VRVolmH4bI6EJgwptvqARDrVQmDRSJVh5EcUpGYZyBcCiVlpW8RclpeMpZDNX0gRYRN8gy2qimxR1AeRxWmdOlVpkz-pWn3MdM1kkq4yIbESTCiNVctcqU7iI2VSkYQ1gTrSuY24fpYtS4GGnmP4EssoYZxWoDfZO6IntesSVZToDBF2kSwhunVEpNBHiLe2yi_Q5YhamY3MqQciKSbM3yKTFaYr8_W1gsWMIpFysuUoXnRi62LYwV1qpejgZG13cpHu4zlHWvJW4IjtvWay5VZflm-L1VsROZGcBDMHp0f2vG7HfiKUHZwf2QtAp7JMRosUs81Hpm_wnHPR_6GYweX9RzzfszYv8dP4I_BLd8uybti73EctEFOy3pQdzsj9EGl-leHUdeuM46zUu8CQkozkDaCoFuH66yerEsJb2HZ96Ql_WUr8_B1UqHJGY7GrCnsgLFUp4esHrUPGg1ZLt_my_rxtUS6LZbFwXBqmWv57EqKYEJFkKRgcT6ezNvp8hkDZSkmr43PxcaqQ8maNDtCDlBv0RpvQd-o2YPSnwBnZWClNsJUctF9HV6TpXilXTjvlgPGTelPYpdCN5SSoObRsV7QSZmtreHMkocfyQX03bkWrXA6sh6fq0tsiumD6S98oT_C9zRANMlFXNFXBpZk0gHUKR0ausnfH81fVaRLtOvQk0ZR0aWgmehuvr0REtftfBGvf1tmRTqhceB-QTtj9N8Ur8XgpWf4lBE3JHe3M11KCKfBuf3_ZrXadS1PxzsP1P_5iGNHCu3SxD1qHJK0EWth2tD2hrQMLKitv9AMZxaU2tSi7QNdqTVMipPCjqb1ncIjJ_AE) | [.tex source](examples/stable_genus3_graphs.tex)

## TODO

* Arrow tips and directed edges in the preview.
* Other vertex shapes.

## Local Installation

The editor uses JavaScript modules, so opening `index.html` directly from disk (`file://`) does not work; it has to be served by a web server. For example with Python 3:

```bash
git clone https://github.com/max-schwegele/dual-graph-editor.git
cd dual-graph-editor
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Any other local server works too, e.g. `npx http-server` or the "Live Server" extension of VS Code.

## Development

The editor itself needs nothing but a web server. The tests and the tools need [Node.js](https://nodejs.org/) 22 or newer:

```bash
npm install                                  # Playwright, for the browser tests
npx playwright install chromium              # the headless browser it drives
npm test                                     # all tests
```

* `npm run test:unit`: export and import of the TikZ code, edges, legs, selections and boxes, every library in `examples/`, and the links of this README.
* `npm run test:browser`: the editor in headless Chromium: drawing, tools, import, links, autosave and the phone layout.
* `npm run test:latex`: every library in `examples/` compiles with `pdflatex`, and `tools/verify.mjs` finds the preview where pdfTeX puts it (skipped if `pdflatex` or `pdftocairo` is missing).

More tools, in `tools/`:

* `npm run screenshots` writes `examples/gallery.tex` (exported by the editor itself), the gallery of this README and all pictures in `img/`. The gallery is built in `tools/examples.js`. Needs `pdflatex`, `pdftoppm` and a network connection for MathJax.
* `node tools/verify.mjs` checks the geometry of the preview against pdfTeX (needs `pdflatex` and `pdftocairo`).
* `node tools/find-overlaps.mjs <library.tex>` lists labels that touch an edge, a leg, a vertex or another label (needs the editor served on port 8765).
* `node tools/export-with-browser.mjs` writes a library through the editor itself, and `tools/preview.sh` typesets one. `tools/build-stable.mjs` made the genus 2 and 3 examples from the files of the Stable Curves Visualizer.

## License

This project is open-source under the [MIT License](LICENSE).
