<img src="brand/khmerbible.svg" alt="Khmer Bible" width="84" height="84">

# Khmer Bible · ព្រះគម្ពីរខ្មែរ

[Read John](https://khmerbible.com) · [Explore John 1:34](https://khmerbible.com/#1:34/ask) · [MCP endpoint](https://khmerbible.com/mcp)

A Khmer-first reader and read-only Model Context Protocol server. The current public preview covers an AI-assisted draft of John, Edition 8. Cambodian editorial and biblical-language review are pending. The Khmer adaptation of Khmer ULB 12.1 is under CC BY-SA 4.0. Open the reader's draft notice or read the MCP credits resource for full source attributions. The reader code and font files are separate from the edition data.

## Ask a question

In the reader, select a verse and press **សួរ**. Search the existing notes in Khmer or English. Change the scope to យ៉ូហានទាំងមូល for a book-wide search. Search and questions stay in the browser. Related notes may leave a question unresolved.

In an MCP client, add a Streamable HTTP server at `https://khmerbible.com/mcp`. This endpoint accepts MCP POST requests, so visiting it directly in a browser does not start a chat. No sign-in or payment is required by the server. The client supplies its own model and may have its own fees and privacy terms. Avoid sending personal or sensitive details.

Try *Does chosen mean anointed in John 1:34?* Start with `ask_translation`, compare the printed readings in `compare_readings`, then look at the Greek position in `study_word` and the related verse 1:41. Cite the relevant bilingual record and distinguish it from interpretation. Never invent a translator's reason. Try the `study_with_evidence` prompt if supported.

| Tool | Purpose |
| --- | --- |
| ask_translation | Retrieve a verse record or rank possible passages |
| explain_translation | Inspect Khmer, Greek, decision fields, source lines and related verses |
| study_word | Explain a one-based word position, see phrase alignments and page through lemma occurrences |
| compare_readings | Compare the ULB, draft, earlier pilot editions where available and the Greek apparatus |
| search_study | Find text, Greek forms or notes using keywords |
| read_context | Read up to five verses before and after a verse |

Read `khmerbible://john/method` and `khmerbible://john/credits` for scope and sources. Study links point to further reading. They do not establish that a particular resource informed a choice. John 5:4 and 7:53–8:11 are labeled separately as Robinson–Pierpont readings from the SBLGNT apparatus. They have no MorphGNT analysis here.

## Local development

Use Node 24 LTS or newer. The reproducible build takes the editorial study.json snapshot as input. The manuscript, notes and generated files stay outside Git. Obtain the preview data with the opt-in command below or set STUDY_INPUT to the local John 8 study.json file.

```sh
npm ci
npm run fetch-preview
npm test
npm start
```

Open http://127.0.0.1:8080/ or connect to http://127.0.0.1:8080/mcp. For a local stdio client use command `node` and the absolute path to `dist/stdio.js` as its single argument. No keys or AI providers are needed.

The public reader is generated as one offline file at bundle/index.html. The service reads the matching bundle/manifest.json and bundle/study.json. To deploy, mount the bundle at /data in the Docker container, set PUBLIC_ORIGIN to the exact HTTPS origin and route the proxy to container port 8080. Use /healthz for readiness. No database, account system or embedding service is required.

The fonts in reader/ are distributed under their accompanying SIL Open Font License notices. See [architecture and operations](ARCHITECTURE.md).
