// Exercise text and the thumbs together, including the small phone and late insets.
({ cuts, course = false }) => {
  const test = course ? window.qa : window.study
  const controls = course ? test.touch : test.controls
  const frame = course ? document.querySelector('#course') : test.frame
  const prefs = course ? test.touch.prefs : test.settings
  const find = selector => document.querySelector(selector)
  const names = course ? ['#vitals','#weapon','#tide','#target','#hint','.reticle'] :
    ['.identity','.weapons','.heading','.heading div','.vitals','.sight','.caption','#signal']
  const errs = new Map()
  function problem(name, state, data) {
    if (!errs.has(name)) errs.set(name, [state,data])
  }
  let count = 0
  const intersects = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > .25 &&
    Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > .25
  const box = el => {
    const {left,top,right,bottom} = el.getBoundingClientRect()
    return {left,top,right,bottom}
  }
  for (const notch of cuts) {
    if (course) {
      controls.root.style.padding = notch.map(x => x + 'px').join(' ')
      ;['t','r','b','l'].forEach((edge,i)=>frame.style.setProperty('--' + edge, (8 + notch[i]) + 'px'))
    } else {
      ;['t','r','b','l'].forEach((edge,i)=>frame.style.setProperty('--test-' + edge, notch[i] + 'px'))
    }
    for (const left of [false,true]) for (const uiScale of [.8,1,1.5]) for (const subtitles of [0,1,2,3]) {
      Object.assign(prefs,{size:'large',left,uiScale,subtitles})
      controls.deck = 'play'
      if (course) {
        controls.render()
        test.fit()
        find('#vitals').textContent = '✚ 100   ∿ 100   ◆ 3'
        find('#weapon').textContent = 'Sparrow  12 / 96'
        find('#tide').textContent = '≋ ↑ High · Lap 5'
        find('#target').textContent = 'Camera · 18 m'
        find('#hint').textContent = 'Interrupted'
      } else {
        test.fit()
        find('#signal').textContent = 'Camera · 18 m'
      }
      const state = {left,uiScale,subtitles,notch}
      const [t,r,b,l] = notch, area = box(frame)
      const keys = [...controls.root.querySelectorAll('.touch:not(.touch-look)')].map(el=>[el.dataset.action,box(el)])
      if (!keys.length) problem('no controls at a supported size', state, area)
      const regions = names.map(id=>[id,box(find(id))])
      for (const [name,a] of regions) {
        if (a.left < area.left+l || a.right > area.right-r || a.top < area.top+t || a.bottom > area.bottom-b)
          problem(name+' outside safe area',state,a)
        for (const [other,rect] of [...keys,...regions]) {
          if (name !== other && intersects(a,rect)) problem(name+' overlaps '+other,state,[a,rect])
        }
      }
      const caption = find(course?'#hint':'.caption')
      if (caption.scrollHeight > caption.clientHeight + 1)
        problem('caption overflow',state,box(caption))
      if (parseFloat(getComputedStyle(caption).fontSize) !== [16,19,22,26][subtitles])
        problem('caption size',state,getComputedStyle(caption).fontSize)
      ++count
    }
  }
  return {count,errors:Object.fromEntries(errs)}
}
