"""Original inline landscape, drawn for the chapter masthead."""
import math,random
def draw():
    rng=random.Random(831)
    def r(a,b):return rng.uniform(a,b)
    s=['''<svg viewBox="0 0 860 216" width="860" height="216" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="sky" x2=".3" y2="1"><stop stop-color="#dde6d9"/><stop offset=".55" stop-color="#fff0cb"/><stop offset=".72" stop-color="#fbd699"/><stop offset="1" stop-color="#aec6b8"/></linearGradient>
<linearGradient id="water" x2=".1" y2="1"><stop stop-color="#f5e7ba"/><stop offset=".45" stop-color="#b6cec1"/><stop offset="1" stop-color="#7fa9a0"/></linearGradient>
<linearGradient id="paper"><stop stop-color="#f7f2e2"/><stop offset=".21" stop-color="#f7f2e2" stop-opacity=".95"/><stop offset=".52" stop-color="#ffefd6" stop-opacity=".06"/><stop offset="1" stop-color="#f7f2e2" stop-opacity="0"/></linearGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="3" stitchTiles="stitch"/></filter>
<radialGradient id="haze"><stop stop-color="#ffde86" stop-opacity=".85"/><stop offset="1" stop-color="#fdda8b" stop-opacity="0"/></radialGradient></defs>
<path fill="url(#sky)" d="M0 0h860v216H0z"/><circle cx="543" cy="92" r="118" fill="url(#haze)"/><circle cx="543" cy="92" r="30" fill="#fffcde"/>''']
    add=s.append
    for i in range(35):
        x=r(190,876);y=r(22,105);w=r(5,99)
        add(f'<path opacity=".3" fill="#fffae6" d="M{x:.1f} {y:.1f}q{w/4:.1f} {-r(2,6):.1f} {w:.1f} 0l-32 1z"/>')
    def ridge(pts,colour,base,scale=1):
        coords=[]
        for (x,y),(x2,y2) in zip(pts,pts[1:]):
            for i in range(x,x2,3):
                z=y+(y2-y)*(i-x)/(x2-x)+scale*(math.sin(i/9)+.6*math.sin(i/5)+r(-1,1))
                coords.append(f'{i},{z:.1f}')
        add(f'<path d="M{pts[0][0]} {base} L'+' '.join(coords)+f' {pts[-1][0]} {base}Z" fill="{colour}"/>')
    ridge([(0,69),(312,72),(416,102),(483,88),(538,109),(574,111),(655,74),(713,92),(786,52),(866,78)],'#d5c8a3',143)
    ridge([(0,108),(380,60),(450,107),(526,125),(610,100),(697,95),(757,80),(866,52)],'#acb8a1',145,1.5)
    ridge([(0,45),(342,78),(449,117),(524,136),(570,127),(631,119),(760,86),(866,37)],'#789a8d',145)
    ridge([(0,102),(341,83),(395,117),(469,138),(521,141),(641,136),(718,108),(771,105),(866,75)],'#497873',150,1.2)
    add('<path fill="url(#water)" d="M0 136h860v80H0z"/>')
    for i in range(264):
        x=r(240,850); y=r(136,218);w=r(3,54)
        color='#fff9d7' if abs(x-532)<r(5,80) or i%3==0 else '#377775'
        add(f'<path fill="{color}" opacity="{r(.1,.52):.2f}" d="M{int(x)} {y:.1f}l{w:.1f} 0 -8 {r(.3,1.4):.1f}z"/>')
    ridge([(557,139),(658,119),(714,122),(758,109),(809,91),(870,72)],'#365f5c',141,1.1)
    for i in range(25):
        x=int(r(671,799));y=126-int((x-671)*.19)+int(r(-4,6)); w=int(r(4,10))
        add(f'<path fill="#d5be8c" d="M{x} {y}h{w}v7h-{w}z"/><path fill="#8c6650" d="M{x-1} {y}l{w//2+1} -3 {w//2+2} 3z"/>')
    ridge([(615,142),(699,129),(729,135),(844,102),(870,95)],'#285756',145,1.3)
    for x,y,sc in [(416,148,.35),(476,157,.53),(654,181,1.08)]:
        add(f'''<g transform="translate({x} {y}) scale({sc})">
<path d="M-55 4h103l-33 3 -67 -1zM-36 9l39 1 -26 2zM-1 15l25 -2 -8 3z" fill="#3d635b" opacity=".55"/>
<path fill="#163f40" d="M-48 -10Q-5 -1 46 -13L30 1Q-8 6 -36 0z"/><path fill="#b65c32" d="M-43 -7Q0 0 42 -10L37 -7Q0 1 -40 -5Z"/>
<path stroke="#493f34" stroke-width="1.7" d="M-4 -6v-80M-10 -81l48 64"/>
<path fill="#f8e4bb" d="M-8 -77Q-12 -43 -38 -17L-8 -14Z"/>
<path fill="#bd6b39" d="M-1 -71Q11 -40 37 -16L-1 -12Z"/>
<path fill="#e8a55b" d="M1 -60Q10 -34 29 -19L5 -17Z"/>
<path stroke="#fff2cc" d="M-45 -12l41 -68M-30 -18l20 -35" stroke-width=".7"/>
<path fill="#143c3d" d="M-22 -7q0 -14 5 -10l5 10z"/><circle cx="-18" cy="-19" r="2.5" fill="#143c3d"/>
</g>''')
    for x,y,size in [(447,44,1),(472,53,.68),(430,60,.58),(614,38,.65),(632,28,.48)]:
        add(f'<path transform="translate({x},{y}) scale({size})" d="M-10 -3Q-4 -4 0 1 Q2 -4 10 -5 Q5 -4 0 4 Q-5 -2 -10 -3" fill="#2b5954"/>')
    ridge([(668,219),(708,209),(746,186),(800,167),(870,149)],'#214d49',225,2)
    for x,y,h in [(866,181,164),(815,177,104),(769,191,63)]:
        add(f'<g transform="translate({x} {y}) scale({h/110})"><path d="M0 12Q1 -48 -24 -98 Q-2 -68 8 10Z" fill="#173f3e"/>')
        for a in [-165,-135,-106,-74,-45,-15,25,50,87,116]:
            add(f'<g transform="translate(-23 -96) rotate({a})"><path fill="#163e3d" d="M0 0 Q22 -19 47 12 Q29 -5 0 0"/>')
            for i in range(2,42,3):
                y1=-.73*i+.021*i*i
                add(f'<path fill="#163e3d" d="M{i} {y1:.1f}l6 {r(4,13):.1f} -3 -9Z"/>')
            add('</g>')
        add('</g>')
    add('<path fill="url(#paper)" d="M0 0h860v216H0z"/><rect width="100%" height="100%" filter="url(#grain)" opacity=".12" style="mix-blend-mode:multiply"/></svg>')
    return ''.join(s)
