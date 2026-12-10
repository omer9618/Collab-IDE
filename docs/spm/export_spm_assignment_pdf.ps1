param(
    [string]$DocxPath = "C:\Users\Admin\Downloads\CollabIDE-demo\docs\spm\GroupNo_CollabIDE_ScrumJira_Final.docx",
    [string]$PdfPath  = "C:\Users\Admin\Downloads\CollabIDE-demo\docs\spm\GroupNo_CollabIDE_ScrumJira_Final.pdf"
)

Write-Host "Launching Microsoft Word COM automation..."
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0

try {
    Write-Host "Opening $DocxPath..."
    $doc = $word.Documents.Open($DocxPath, $false, $false)

    # First pass field update (creates TOC 1 / TOC 2 styles if not yet instantiated)
    $doc.Fields.Update() | Out-Null

    # Enforce clean Sans-Serif Segoe UI and compact spacing on Word's built-in TOC 1 & TOC 2 styles
    foreach ($sName in @("TOC 1", "TOC 2")) {
        try {
            $st = $doc.Styles.Item($sName)
            $st.Font.Name = "Segoe UI"
            if ($sName -eq "TOC 1") {
                $st.Font.Size = 9.5
                $st.Font.Bold = 1
                $st.ParagraphFormat.SpaceBefore = 2
                $st.ParagraphFormat.SpaceAfter = 1.5
            } else {
                $st.Font.Size = 9.0
                $st.Font.Bold = 0
                $st.ParagraphFormat.SpaceBefore = 0.5
                $st.ParagraphFormat.SpaceAfter = 1.0
            }
            $st.ParagraphFormat.LineSpacingRule = 0
        } catch {
            Write-Warning "Style $sName notice: $_"
        }
    }

    Write-Host ("TablesOfContents count: " + $doc.TablesOfContents.Count)
    for ($i = 1; $i -le $doc.TablesOfContents.Count; $i++) {
        $doc.TablesOfContents.Item($i).Update()
        Write-Host "Updated TOC #$i"
    }

    # Update header and footer fields (PAGE / NUMPAGES)
    foreach ($sec in $doc.Sections) {
        $sec.Headers.Item(1).Range.Fields.Update() | Out-Null
        $sec.Footers.Item(1).Range.Fields.Update() | Out-Null
        $sec.Footers.Item(2).Range.Fields.Update() | Out-Null
    }

    # Second pass TOC update to ensure page numbers reflect final TOC pagination!
    for ($i = 1; $i -le $doc.TablesOfContents.Count; $i++) {
        $doc.TablesOfContents.Item($i).Update()
    }
    $doc.Fields.Update() | Out-Null

    $pages = $doc.ComputeStatistics(2)
    Write-Host "Total compiled document pages: $pages pages"

    Write-Host "Saving updated DOCX with populated TOC and List of Figures..."
    $doc.Save()

    Write-Host "Exporting to PDF: $PdfPath..."
    $doc.ExportAsFixedFormat($PdfPath, 17)
    $doc.Close($false)
    Write-Host "Successfully compiled and exported $PdfPath ($pages pages)!"
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
