// The page reads and links without this. It shortens the way to the reader,
// as the landing page does, and names the review site's address.
const {reader,review}=SITE.sites
for(const a of document.querySelectorAll('a[data-reader]'))a.href=reader+a.getAttribute('href').replace(/^\/JHN/,'/')
for(const a of document.querySelectorAll('a[data-review]')){if(review)a.href=review+'/';else a.hidden=true}
// The browser's bar takes the color the page starts with.
const crown=()=>{document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.documentElement).getPropertyValue('--spine').match(/#\w+/)[0]}
document.addEventListener('themechange',crown)
// The head script ran before the marks existed.
paintTheme()
