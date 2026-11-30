#!/bin/sh
# tools/preview.sh <library.tex> <work directory>: a PDF with every graph of a library, one per page
lib="$1"; dir="$2"; mkdir -p "$dir"; cp "$lib" "$dir/lib.tex"
{
  printf '%s\n' '\documentclass[border=2mm, multi=tikzpicture]{standalone}'
  printf '%s\n' '\usepackage{amsmath,amssymb}\usepackage{tikz}\usetikzlibrary{bbox}'
  printf '%s\n' '\input{lib.tex}' '\begin{document}'
  grep -o 'csname graph:[^\\]*' "$lib" | sed 's/csname graph://' | grep -v '#' | while read -r n; do printf '%s\n' "\\DualGraph{$n}"; done
  printf '%s\n' '\end{document}'
} > "$dir/preview.tex"
(cd "$dir" && pdflatex -interaction=nonstopmode -halt-on-error preview.tex | grep -E '^!|^l\.[0-9]|Output written')
