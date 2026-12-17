import { jest } from '@jest/globals';
import { graphql, GraphQLObjectType, GraphQLSchema } from 'graphql';

import { BiospecimensType } from './biospecimen/types/biospecimen';
import { ParticipantsType } from './participant/types/participant';

const schema = new GraphQLSchema({
  query: new GraphQLObjectType({
    name: 'Query',
    fields: {
      Biospecimen: { type: BiospecimensType, resolve: () => ({}) },
      Participant: { type: ParticipantsType, resolve: () => ({}) },
    },
  }),
});

const runWithSearch = async (source: string) => {
  const _source = { sample_id: 'SA1', participant_id: 'PT1', files: [{ file_id: 'FI1' }, { file_id: 'FI2' }] };
  const search = jest.fn(async (_params: Record<string, unknown>) => ({
    body: { hits: { total: { value: 1 }, hits: [{ _id: '1', _source }] }, aggregations: {} },
  }));
  const result = await graphql({ schema, source, contextValue: { esClient: { search } } });
  expect(result.errors).toBeUndefined();
  expect(search).toHaveBeenCalledTimes(1);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { data: result.data as any, params: search.mock.calls[0][0] };
};

const excludesOf = async (index: string, node: string) =>
  (await runWithSearch(`{ ${index} { hits { edges { node { ${node} } } } } }`)).params._source_excludes;

const SEQ_EXP_FIELDS = 'files.sequencing_experiment.analysis_files';

describe('Biospecimen searches', () => {
  it('excludes the heavy parts of the document that are not selected', async () => {
    expect(await excludesOf('Biospecimen', 'sample_id')).toEqual(['participant', 'study', 'files']);
    expect(await excludesOf('Biospecimen', 'participant { participant_id } study { name }')).toEqual(['files']);
  });

  it('keeps files when only their total is selected', async () => {
    const { data, params } = await runWithSearch(
      '{ Biospecimen { hits { edges { node { files { hits { total } } } } } } }'
    );
    expect(params._source_excludes).toEqual([
      'participant',
      'study',
      'files.biospecimens',
      'files.sequencing_experiment',
    ]);
    expect(data.Biospecimen.hits.edges[0].node.files.hits.total).toBe(2);
  });

  it('keeps the sequencing experiment when selected, including through aliases and fragments', async () => {
    const { params } = await runWithSearch(`
      query { Biospecimen { hits { edges { node { ...B } } } } }
      fragment B on Biospecimen {
        f: files { hits { edges { node { s: sequencing_experiment { ldm_sample_id } } } } }
      }`);
    expect(params._source_excludes).toEqual(['participant', 'study', 'files.biospecimens', SEQ_EXP_FIELDS]);
  });

  it('does not fetch documents for aggregations', async () => {
    const { params } = await runWithSearch('{ Biospecimen { aggregations { sample_type { buckets { key } } } } }');
    expect(params.size).toBe(0);
  });
});

describe('Participant searches', () => {
  it('excludes the files when they are not selected', async () => {
    expect(await excludesOf('Participant', 'participant_id ethnicities { display }')).toEqual(['files']);
  });

  it('keeps only the selected parts of the files', async () => {
    expect(
      await excludesOf(
        'Participant',
        'files { hits { total edges { node { file_id sequencing_experiment { experimental_strategies } } } } }'
      )
    ).toEqual(['files.biospecimens', SEQ_EXP_FIELDS]);
    expect(
      await excludesOf(
        'Participant',
        `files { hits { edges { node { biospecimens { hits { total } }
          sequencing_experiment { analysis_files { file_id } } } } } }`
      )
    ).toEqual([]);
  });

  it('does not fetch documents for aggregations', async () => {
    const { params } = await runWithSearch('{ Participant { aggregations { sex { buckets { key } } } } }');
    expect(params.size).toBe(0);
  });
});
