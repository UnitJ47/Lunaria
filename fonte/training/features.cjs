const hq=require('../public/comic-reader.js'),fs=require('fs');
const [,,W,H]=process.argv;
const {boxes}=hq.detect(fs.readFileSync(0),+W,+H);
console.log(JSON.stringify(boxes.map(({x0,y0,x1,y1,metrics})=>[x0/W,y0/H,x1/W,y1/H,metrics])));
