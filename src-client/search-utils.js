// TODO: rewrite the client search

import * as search from '../lib/search/index.js';
import config from './config.js';
import * as util from './util.js';


let s;    /* search.Search */

/**
 * Load the search index.
 * @returns A Promise which's resolved once the index is loaded.
 */
export async function loadSearchIndex() {
  return util.loadScript(pageInfo.relRoot + config.INDEX_SEARCH)
    .then(v => {
      s = new search.Search(searchIndex);
      return v;
    })
}


/**
 * Loads the info index.
 * @returns A Promise.
 */
export async function loadInfoIndex() {
  return util.loadScript(pageInfo.relRoot + config.INDEX_INFO);
}



// temporary function.
function getFieldBiasingFactors() {
  return {
    'title':    config.F_TITLE,
    'about':    config.F_ABOUT,
    'content':  config.F_CONTENT,
    'tags':     config.F_TAGS,
    'authors':  config.F_AUTHORS,
  };
}


/**
 * Makes a Query object.
 * @param text The query string.
 * @param [tokenList] Optional array to place tokens.
 * @returns A search.Query instance.
 */
export function createQuery(text, tokenList) {
  const termsInIndex = s.index.getAllTerms();

  const q = search.Query.parseQueryString(text, (q, t, options, extras) => {
    q.term(t, options);
    tokenList.push(t);

    /* allow partial matches */
    if (extras.allowPartials) {
      const substrs = [];
      const subOpts = {
        weight: options.weight * 0.05,
        presence: search.Query.OPTION,
        fields: options.fields,
      };

      for (const term of termsInIndex)
        if (term.includes(t)) {
          substrs.push(term);
          tokenList.push(t);
        }
      q.term(substrs, subOpts);
    }
  });

  return q;
}

/**
 * Perform a query.
 * @param q The query string or object.
 * @returns An array of documents, or null.
 */
export function query(q) {
  if (!(q instanceof search.Query))
    q = createQuery(q);

  for (const [fieldName, weight] of Object.entries(getFieldBiasingFactors()))
    s.setFieldWeight(fieldName, weight);
  const results = s.match(q);

  return Object.entries(results)
    .map(([docRef, val]) => ({
      docUid: docRef,
      pageInfo: infoIndex[docRef],
      score: val,
    }));
}


/**
 * Sorting functions
 */
export const sortFuncs = {};


/**
 * Register a sorting function.
 * @param name The name of the func.
 * @param fn The sorting function ((a, b) => ...).
 */
export function registerSortingFunc(name, fn) {
  sortFuncs[name] = function(arr, rev = false) {
    const revVal = rev ? -1 : 1;
    return arr.sort((a, b) => fn(a, b) * revVal);
  };
}


/* Register some preset sorting funcs. */
registerSortingFunc('relevance',
  (a, b) => b.score - a.score);
registerSortingFunc('title',
  (a, b) => a.pageInfo.title < b.pageInfo.title ? -1 : 1);
registerSortingFunc('published',
  (a, b) => a.pageInfo.published < b.pageInfo.published ? -1 : 1);
registerSortingFunc('updated',
  (a, b) => a.pageInfo.updated < b.pageInfo.updated ? -1 : 1);
