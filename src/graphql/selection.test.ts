import { jest } from '@jest/globals';
import { graphql, GraphQLObjectType, GraphQLSchema } from 'graphql';

import { BiospecimensType } from './biospecimen/types/biospecimen';

const schema = new GraphQLSchema({
  query: new GraphQLObjectType({
    name: 'Query',
    fields: { Biospecimen: { type: BiospecimensType, resolve: () => ({}) } },
  }),
});

const runWithSearch = async (source: string) => {
  const _source = { sample_id: 'SA1', files: [{ file_id: 'FI1' }, { file_id: 'FI2' }] };
  const search = jest.fn(async (_params: Record<string, unknown>) => ({
    body: { hits: { total: { value: 1 }, hits: [{ _id: '1', _source }] }, aggregations: {} },
  }));
  const result = await graphql({ schema, source, contextValue: { esClient: { search } } });
  expect(result.errors).toBeUndefined();
  expect(search).toHaveBeenCalledTimes(1);
  return { data: result.data as any, params: search.mock.calls[0][0] };
};

const excludesOf = async (node: string) =>
  (await runWithSearch(`{ Biospecimen { hits { edges { node { ${node} } } } } }`)).params._source_excludes;

describe('Biospecimen searches', () => {
  it('excludes the heavy parts of the document that are not selected', async () => {
    expect(await excludesOf('sample_id')).toEqual(['participant', 'study', 'files']);
    expect(await excludesOf('participant { participant_id } study { name }')).toEqual(['files']);
  });

  it('keeps files when only their total is selected', async () => {
    const { data, params } = await runWithSearch(
      '{ Biospecimen { hits { edges { node { files { hits { total } } } } } } }'
    );
    expect(params._source_excludes).toEqual(['participant', 'study', 'files.sequencing_experiment']);
    expect(data.Biospecimen.hits.edges[0].node.files.hits.total).toBe(2);
  });

  it('keeps the sequencing experiment when selected, including through aliases and fragments', async () => {
    const { params } = await runWithSearch(`
      query { Biospecimen { hits { edges { node { ...B } } } } }
      fragment B on Biospecimen {
        f: files { hits { edges { node { s: sequencing_experiment { ldm_sample_id } } } } }
      }`);
    expect(params._source_excludes).toEqual(['participant', 'study']);
  });

  it('does not fetch documents for aggregations', async () => {
    const { params } = await runWithSearch('{ Biospecimen { aggregations { sample_type { buckets { key } } } } }');
    expect(params.size).toBe(0);
  });
});
