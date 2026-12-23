"""What makes pdflatex-cached draw the figures again. In the web container:
docker compose exec -T web python3 -B - < qa/figure-cache-test.py
"""
import importlib.machinery
import importlib.util
import sys

path = sys.argv[1] if len(sys.argv) > 1 else '/usr/local/bin/pdflatex-cached'
loader = importlib.machinery.SourceFileLoader('cache', path)
module = importlib.util.module_from_spec(importlib.util.spec_from_loader('cache', loader))
loader.exec_module(module)
key = module.surroundings

figure = rb'\begin{tikzpicture}\draw(0,0)--(1,1);\end{tikzpicture}'
base = rb'Hello \textbf{a} $x=\frac{1}{2}$. ' + figure + rb' end \section{T}'
kept = [
    rb'Bye \emph{b} $y^2=\alpha$. More \cite{z}' + figure + rb' fin',
    rb'Hello ' + figure.replace(b'1,1', b'2,1') + rb' x',
    b'% \\def\\a{3}\nHello ' + figure,
]
drawn_again = [
    rb'\def\a{3} ' + base,
    rb'\small ' + base,
    rb'{\small} ' + base,
    rb'{\small ' + base + b'}',
    rb'\begin{minipage}{3cm}' + base + rb'\end{minipage}',
    base + figure,
    rb'\mylen=4pt ' + base,
    rb'\mylen=5pt ' + base,
    b'\\newcommand{\\a}{%\n 3}' + base,
    b'\\newcommand{\\a}{%\n 4}' + base,
    rb'\foreach \k in {1,2}{' + base + b'}',
    rb'$\global\a=3$ ' + base,
    rb'\textbf{\def\a{5}} ' + base,
    rb'\section{\setk{5}} ' + base,
    rb'\setk{6}' + base,
    figure.replace(rb'\draw', rb'\xdef\q{1}\draw'),
    figure.replace(rb'\draw', rb'\xdef\q{2}\draw'),
]
for text in kept:
    assert key(text) == key(base), text
keys = [key(text) for text in drawn_again]
assert key(base) not in keys and len(set(keys)) == len(keys)
print('ok what makes the figures be drawn again')
