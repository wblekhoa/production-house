import {workspace} from '../../workspace.mjs';
import {catalog} from '../../tools/catalog.mjs';
console.log(JSON.stringify({items:catalog(workspace()).items.length}));
