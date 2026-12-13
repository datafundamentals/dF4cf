# What This Folder Is

At the highest level this folder is an approximately "perfect" copy subset of this entire mono-repo, excluding anything that is not within these two deployable work products, as defined by this consuming html:

```html
<df-standard-pioneer-auth-wrapper>
    <bucket-locator-app></bucket-locator-app>
</df-standard-pioneer-auth-wrapper>
```

## A more careful definition

- everything that is copied into folder is in the exact same location or folder structure in which it appears, within the ./deployed-bucket-locator-extraction/.. mono-repo
- the ../deployed-bucket-locator-extraction should be workable as a fully functional (but comparatively empty) mono-repo once migrated from it's current folder location, and properly renamed
- included within this subset copy or migration (however it is called) is that portion (as defined below) of any guide/*.md files applicable only to <df-standard-pioneer-auth-wrapper> and <bucket-locator-app>

## Notes about relevant build processes

The hint provided by the <df-standard-pioneer-auth-wrapper> <bucket-locator-app></bucket-locator-app> </df-standard-pioneer-auth-wrapper> html provided above indicates the importance of the relevant build processes that also must be included in this work. This would include any relevant rollup and even potentially shell scripts. 

## Notes about guides.

1. There should only be one guide as output
2. It should be named .deployed-bucket-locator-extraction/guides/TECHNICAL_STACK_GUIDE.md
3. It should pull from every other guide in the guides/ folder - going over each, line by line, for relevance.
4. From each source file, it should pull ONLY that part of the file which references exact technology consumed within <df-standard-pioneer-auth-wrapper> and <bucket-locator-app>
5. All such extracted lines from the source files should be de-duped against each other and edited for clarity
6. It should be written for LLMs primarily, less so for human consumption
7. Before completion, it should be re-structured to assist the LLM for error free injest
8. Hint: if there is something about firebase (for example) in the new guide output, you probably did something wrong.
9. The prioritization of the guides for the purposes of LLM does not exclude human needs. It just prioritizes the LLM first. If necessary, consider additional section at the bottom "## For Humans Only" that includes information that an LLM would find duplicative or otherwise not useful.

## Note about thoroughness

After this work is considered complete via the first pass, a second pass would be made through any files in this repository (excepting dependency files such as node_modules contents) as a kind of "Are you sure?" to validate that necessary references to files in this mono-repo to make sure that <df-standard-pioneer-auth-wrapper> and <bucket-locator-app> tech stack and or it's constituent parts are not left behind - either code, or documentation.

## Validation test

If all of the code in this folder was properly copied over, a running static site should be constructable and deployable with <df-standard-pioneer-auth-wrapper> <bucket-locator-app></bucket-locator-app></df-standard-pioneer-auth-wrapper>